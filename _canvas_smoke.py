from playwright.sync_api import sync_playwright

CANVAS_URL = "http://***REMOVED***:5173"

with sync_playwright() as p:
    browser = p.chromium.launch(
        headless=True,
        executable_path=r"C:\Users\Mayn\AppData\Local\ms-playwright\chromium-1223\chrome-win64\chrome.exe"
    )
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)

    print("=== 1. Navigate ===")
    page.goto(CANVAS_URL)
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(3000)
    print(f"Title: {page.title()}")

    print("\n=== 2. Initial nodes ===")
    nodes = page.locator(".react-flow__node").all()
    print(f"Nodes: {len(nodes)}")

    print("\n=== 3. Initial edges ===")
    edges = page.locator(".react-flow__edge").all()
    print(f"Edges: {len(edges)}")

    print("\n=== 4. Open Create Modal ===")
    page.get_by_text("New task").click()
    page.wait_for_timeout(1000)
    page.screenshot(path="D:/UnionAgents/_canvas_01_modal.png", full_page=False)

    print("\n=== 5. Fill Create Form ===")
    page.locator("label:has-text('Title') input").fill("OpenCode Smoke Test Task")
    page.locator("label:has-text('Instruction') textarea").fill("This task was created by OpenCode smoke test automation.")
    page.get_by_role("button", name="Create").click()
    page.wait_for_timeout(2000)
    page.screenshot(path="D:/UnionAgents/_canvas_02_after_create.png", full_page=False)

    print("\n=== 6. Nodes after create ===")
    nodes_after = page.locator(".react-flow__node").all()
    print(f"Nodes: {len(nodes_after)} (was {len(nodes)}, +{len(nodes_after) - len(nodes)})")

    print("\n=== 7. Click node to open drawer ===")
    nodes_after[-1].scroll_into_view_if_needed()
    nodes_after[-1].click()
    page.wait_for_timeout(1500)
    page.screenshot(path="D:/UnionAgents/_canvas_03_drawer.png", full_page=False)

    print("\n=== 8. Check drawer content ===")
    drawer = page.locator(".drawer.open")
    drawer_visible = drawer.is_visible()
    print(f"Drawer open: {drawer_visible}")

    # Check drawer sections
    payload_section = page.locator(".drawer-section:has-text('Payload')").is_visible()
    acceptance_section = page.locator(".drawer-section:has-text('Acceptance')").is_visible()
    events_section = page.locator(".drawer-section:has-text('Events')").is_visible()
    print(f"Payload section: {payload_section}")
    print(f"Acceptance section: {acceptance_section}")
    print(f"Events section: {events_section}")

    # Get events
    event_rows = page.locator(".event-row").all()
    print(f"Event rows: {len(event_rows)}")
    for ev in event_rows[:5]:
        ev_type = ev.locator("strong").inner_text()
        print(f"  event_type: {ev_type}")

    print("\n=== 9. Check agent list ===")
    agent_rows = page.locator(".agent-row").all()
    print(f"Agent rows: {len(agent_rows)}")
    for a in agent_rows[:5]:
        name = a.locator("strong").inner_text()
        print(f"  agent: {name}")

    print("\n=== 10. Check status colors ===")
    status_dots = page.locator(".status-dot").all()
    status_colors = set()
    for dot in status_dots[:20]:
        color = dot.get_attribute("style") or ""
        import re
        m = re.search(r"background:\s*([^;\"]+)", color)
        if m:
            status_colors.add(m.group(1))
    print(f"Status colors in use: {status_colors}")

    print("\n=== 11. Console errors ===")
    for e in errors[:10]:
        print(f"  ERROR: {e}")

    page.screenshot(path="D:/UnionAgents/_canvas_04_final.png", full_page=True)
    print("\nDONE - screenshots saved")
    browser.close()
