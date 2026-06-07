#!/bin/bash
# 无影02 O4/R4 poll loop 部署脚本
# 在无影02 (47.121.242.54) 上以 root 执行

set -e

echo "=== 1. 拉取最新 systemd units ==="
cd /root/UnionAgents
git pull origin master 2>/dev/null || git clone git://111.228.42.18/ua-workspaces.git /tmp/ua-pull \
    && cp /tmp/ua-pull/deploy/systemd/*.service /etc/systemd/system/ \
    && rm -rf /tmp/ua-pull

# 如果已 clone 过
cp deploy/systemd/r4-wuying02.service /etc/systemd/system/ 2>/dev/null
cp deploy/systemd/o4-wuying02.service /etc/systemd/system/ 2>/dev/null

echo "=== 2. 停止旧进程 ==="
systemctl stop r4-wuying02 2>/dev/null || true
systemctl stop o4-wuying02 2>/dev/null || true
pkill -f "agent-name R4" 2>/dev/null || true
pkill -f "agent-name O4" 2>/dev/null || true
sleep 2

echo "=== 3. 启用并启动 ==="
systemctl daemon-reload
systemctl enable r4-wuying02 o4-wuying02
systemctl start r4-wuying02 o4-wuying02

echo "=== 4. 验证 ==="
sleep 3
systemctl status r4-wuying02 --no-pager -l | head -5
echo "---"
systemctl status o4-wuying02 --no-pager -l | head -5
echo "---"
echo "检查 poll 日志："
journalctl -u r4-wuying02 --no-pager -n 5
echo "---"
journalctl -u o4-wuying02 --no-pager -n 5
