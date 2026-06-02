from playwright.sync_api import sync_playwright
import json

CANVAS_URL = "http://***REMOVED***:5173"

with sync_playwright() as p:
    browser = p.chromium.launch(
        headless=True,
        executable_path=r"C:\Users\Mayn\AppData\Local\ms-playwright\chromium-1223\chrome-win64\chrome.exe"
    )
    page = browser.new_page(viewport={"width": 1440, "height": 900})

    # Collect console errors
    errors = []
    page.on("console", lambda msg: errors.append(f"[{msg.type}] {msg.text}") if msg.type == "error" else None)

    print("=== 1. Navigate to Canvas ===")
    page.goto(CANVAS_URL)
    page.wait_for_load_state("networkidle")
    print(f"Title: {page.title()}")
    page.wait_for_timeout(2000)  # wait for React Flow to render

    print("\n=== 2. Take screenshot (initial) ===")
    page.screenshot(path="D:/UnionAgents/_canvas_01_initial.png", full_page=True)
    print("Screenshot: _canvas_01_initial.png")

    print("\n=== 3. Check task nodes rendered ===")
    nodes = page.locator(".react-flow__node").all()
    print(f"Task nodes found: {len(nodes)}")

    print("\n=== 4. Check edges rendered ===")
    edges = page.locator(".react-flow__edge").all()
    print(f"Edges found: {len(edges)}")

    print("\n=== 5. Click 'New task' button ===")
    new_task_btn = page.get_by_text("New task").first
    if new_task_btn:
        new_task_btn.click()
        page.wait_for_timeout(1000)
        page.screenshot(path="D:/UnionAgents/_canvas_02_new_task_modal.png", full_page=True)
        print("New task modal opened")
    else:
        print("'New task' button not found")

    print("\n=== 6. Create a new task ===")
    # Find title input in modal
    title_input = page.locator('input[placeholder*="title"], input[name="title"], input[type="text"]').first
    if title_input.is_visible():
        title_input.fill("OpenCode smoke test task")
        # Find submit button
        submit = page.get_by_role("button", name="Create").or_(page.get_by_text("Create")).first
        submit.click()
        page.wait_for_timeout(2000)
        page.screenshot(path="D:/UnionAgents/_canvas_03_after_create.png", full_page=True)
        print("Task created")
    else:
        print("Title input not visible, trying alternative selectors...")
        all_inputs = page.locator("input").all()
        print(f"All inputs: {[inp.get_attribute('placeholder') for inp in all_inputs]}")

    print("\n=== 7. Check node count after create ===")
    nodes_after = page.locator(".react-flow__node").all()
    print(f"Nodes after create: {len(nodes_after)}")

    print("\n=== 8. Click a node to open detail drawer ===")
    if nodes_after:
        nodes_after[0].click()
        page.wait_for_timeout(1000)
        page.screenshot(path="D:/UnionAgents/_canvas_04_drawer.png", full_page=True)
        drawer = page.locator("[role='dialog'], .drawer, [aria-label*='detail' i]").first
        print(f"Drawer visible: {drawer.is_visible() if drawer else 'not found'}")

    print("\n=== 9. Check agent panel ===")
    agents = page.get_by_text("agent", exact=False).all()
    print(f"Agent-related elements: {len(agents)}")

    print("\n=== 10. Check event timeline ===")
    events_section = page.get_by_text("event", exact=False).all()
    print(f"Event-related elements: {len(events_section)}")

    print("\n=== Console errors ===")
    for err in errors[:10]:
        print(err)

    print("\n=== Node status colors ===")
    # Check for colored nodes by status
    queued = page.locator('[data-status="queued"], .node-queued').all()
    running = page.locator('[data-status*="run"], .node-running, .node-leased').all()
    done = page.locator('[data-status="done"], .node-done').all()
    failed = page.locator('[data-status*="fail"], .node-failed').all()
    print(f"queued nodes: {len(queued)}, running/leased: {len(running)}, done: {len(done)}, failed: {len(failed)}")

    page.screenshot(path="D:/UnionAgents/_canvas_05_final.png", full_page=True)
    print("\nFinal screenshot: _canvas_05_final.png")

    browser.close()
    print("\n=== DONE ===")
