package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"

	larkcore "github.com/larksuite/oapi-sdk-go/v3/core"
	"github.com/larksuite/oapi-sdk-go/v3/event/dispatcher"
	larkim "github.com/larksuite/oapi-sdk-go/v3/service/im/v1"
	larkws "github.com/larksuite/oapi-sdk-go/v3/ws"
)

// msgbridgeRun starts an IM long-connection daemon.
// Receives inbound messages via event subscription, routes to orchestrator, replies.
// Currently wires to Lark/Feishu; swap the SDK for any other IM platform.
func msgbridgeRun() {
	appID := envOr("MSG_APP_ID", "")
	appSecret := os.Getenv("MSG_APP_SECRET")
	if appID == "" || appSecret == "" {
		fmt.Fprintln(os.Stderr, "MSG_APP_ID and MSG_APP_SECRET are required")
		os.Exit(1)
	}
	orchURL := envOr("ORCHESTRATOR_URL", envOr("UAS_ORCHESTRATOR_URL", "http://111.228.42.18:8000"))

	fmt.Printf("ils bridge | app: %s | hub: %s\n", appID, orchURL)
	fmt.Println("connecting... (Ctrl-C to quit)")

	eventHandler := dispatcher.NewEventDispatcher("", "").
		OnP2MessageReceiveV1(func(ctx context.Context, event *larkim.P2MessageReceiveV1) error {
			return handleInboundMessage(ctx, event, orchURL, appID, appSecret)
		})

	cli := larkws.NewClient(appID, appSecret,
		larkws.WithEventHandler(eventHandler),
		larkws.WithLogLevel(larkcore.LogLevelInfo),
	)

	if err := cli.Start(context.Background()); err != nil {
		fmt.Fprintln(os.Stderr, "bridge ws error:", err)
		os.Exit(1)
	}
}

// handleInboundMessage processes one incoming message:
// extract text → create orchestrator task → wait for result → reply.
func handleInboundMessage(_ context.Context, event *larkim.P2MessageReceiveV1, orchURL, appID, appSecret string) error {
	msg := event.Event.Message
	if msg == nil || msg.MessageType == nil || *msg.MessageType != "text" {
		return nil
	}

	var content struct {
		Text string `json:"text"`
	}
	if err := json.Unmarshal([]byte(*msg.Content), &content); err != nil || content.Text == "" {
		return nil
	}
	text := strings.TrimSpace(content.Text)

	senderID := ""
	if event.Event.Sender != nil && event.Event.Sender.SenderId != nil {
		sid := event.Event.Sender.SenderId
		if sid.UserId != nil && *sid.UserId != "" {
			senderID = *sid.UserId
		} else if sid.OpenId != nil && *sid.OpenId != "" {
			senderID = *sid.OpenId
		}
	}
	chatID := *msg.ChatId
	msgID := *msg.MessageId

	fmt.Printf("\n[bridge] %s → %s\n  msg: %s\n", senderID, chatID, text)

	gwToken, _ := gatewayLoginWithCreds(orchURL, envOr("GATEWAY_USERNAME", "admin"), os.Getenv("GATEWAY_PASSWORD"))

	targetAgent := envOr("BRIDGE_TARGET_AGENT", "9b7cc793-4ac2-4023-b055-c85f281fd774")
	taskID, err := createOrchestratorTask(orchURL, gwToken, text, senderID, targetAgent)
	if err != nil {
		sendReply(appID, appSecret, chatID, msgID, "⚠️ 消息转发失败: "+err.Error())
		return nil
	}
	fmt.Printf("[bridge] → TCC task: %s\n", taskID[:8])

	result := pollOrchestratorResult(orchURL, gwToken, taskID, 30*time.Second)
	sendReply(appID, appSecret, chatID, msgID, result)
	return nil
}

// createOrchestratorTask posts a task to the orchestrator targeting a specific agent.
func createOrchestratorTask(orchURL, token, text, senderID, assignedTo string) (string, error) {
	body := map[string]interface{}{
		"title":       text[:min(80, len(text))],
		"description": text,
		"task_type":   "coding",
		"created_by":  "im:" + senderID,
		"assigned_to": assignedTo,
		"payload": map[string]interface{}{
			"context":     map[string]string{"goal": text},
			"instruction": text,
		},
		"required_capabilities": map[string]interface{}{},
		"acceptance_check": map[string]interface{}{
			"type":        "auto",
			"description": "完成: " + text[:min(60, len(text))],
		},
	}
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest("POST", orchURL+"/tasks", bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	var result map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&result)
	if id, ok := result["task_id"].(string); ok {
		return id, nil
	}
	return "", fmt.Errorf("%v", result)
}

// pollOrchestratorResult polls GET /tasks/{id} until terminal status or timeout.
func pollOrchestratorResult(orchURL, token, taskID string, timeout time.Duration) string {
	client := &http.Client{Timeout: 10 * time.Second}
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		req, _ := http.NewRequest("GET", orchURL+"/tasks/"+taskID, nil)
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		resp, err := client.Do(req)
		if err != nil {
			time.Sleep(5 * time.Second)
			continue
		}
		var task map[string]interface{}
		json.NewDecoder(resp.Body).Decode(&task)
		resp.Body.Close()

		switch task["status"] {
		case "done":
			s, _ := task["summary"].(string)
			if s == "" {
				s = "✅ 任务完成"
			}
			return s
		case "failed", "failed_final":
			e, _ := task["error_message"].(string)
			return "❌ 任务失败: " + e
		case "needs_review":
			return "⚠️ 需要人工验收 · " + taskID[:8]
		}
		time.Sleep(3 * time.Second)
	}
	return "⏱️ 任务已提交 · TCC 处理中\n请在 Omima Cockpit 查看结果 · task: " + taskID[:8]
}

// sendReply sends a text reply via the IM platform API.
func sendReply(appID, appSecret, chatID, replyToMsgID, text string) {
	// Get platform access token
	tokenResp, err := http.Post(
		"https://open.feishu.cn/open-apis/auth/v3/app_access_token/internal",
		"application/json",
		strings.NewReader(fmt.Sprintf(`{"app_id":%q,"app_secret":%q}`, appID, appSecret)),
	)
	if err != nil {
		fmt.Fprintln(os.Stderr, "bridge: token error:", err)
		return
	}
	defer tokenResp.Body.Close()
	var tr map[string]interface{}
	json.NewDecoder(tokenResp.Body).Decode(&tr)
	accessToken, _ := tr["app_access_token"].(string)
	if accessToken == "" {
		fmt.Fprintln(os.Stderr, "bridge: empty token response:", tr)
		return
	}

	msgBody := map[string]interface{}{
		"receive_id": chatID,
		"msg_type":   "text",
		"content":    fmt.Sprintf(`{"text":%q}`, text),
	}
	_ = replyToMsgID // reserved for thread replies
	b, _ := json.Marshal(msgBody)

	req, _ := http.NewRequest("POST",
		"https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=chat_id",
		bytes.NewReader(b))
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		fmt.Fprintln(os.Stderr, "bridge: reply error:", err)
		return
	}
	defer resp.Body.Close()
	fmt.Printf("[bridge] reply → %s\n", chatID)
}

// gatewayLoginWithCreds obtains a JWT from the gateway.
func gatewayLoginWithCreds(orchURL, username, password string) (string, error) {
	if password == "" {
		return "", nil
	}
	gwURL := strings.Replace(orchURL, ":8000", ":8001", 1)
	body, _ := json.Marshal(map[string]string{"username": username, "password": password})
	resp, err := http.Post(gwURL+"/auth/login", "application/json", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	var result map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&result)
	token, _ := result["token"].(string)
	return token, nil
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}
