from playwright.sync_api import sync_playwright

CANVAS_URL = "http://***REMOVED***:5173"

with sync_playwright() as p:
    browser = p.chromium.launch(
        headless=True,
        executable_path=r"C:\Users\Mayn\AppData\Local\ms-playwright\chromium-1223\chrome-win64\chrome.exe"
    )
    page = browser.new_page(viewport={"width": 1440, "height": 900})

    print("=== Navigate ===")
    page.goto(CANVAS_URL)
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(3000)

    print("=== Initial DOM structure ===")
    # Get all buttons
    buttons = page.locator("button").all()
    print(f"Buttons ({len(buttons)}):")
    for b in buttons[:20]:
        txt = b.inner_text().strip()[:50]
        cls = b.get_attribute("class")
        print(f"  [{cls}] {txt!r}")

    print("\n=== Open New Task modal ===")
    new_task_btn = page.get_by_text("New task").first
    new_task_btn.click()
    page.wait_for_timeout(1500)

    print("\n=== Modal content ===")
    page.screenshot(path="D:/UnionAgents/_modal.png", full_page=False)
    modals = page.locator("[role='dialog'], .modal, [aria-modal='true']").all()
    print(f"Modals found: {len(modals)}")
    for m in modals:
        print(f"  tag={m.evaluate('el => el.tagName')} class={m.get_attribute('class')}")
        inputs = m.locator("input").all()
        print(f"  inputs in modal: {len(inputs)}")
        for inp in inputs:
            ph = inp.get_attribute("placeholder")
            nm = inp.get_attribute("name")
            typ = inp.get_attribute("type")
            print(f"    placeholder={ph!r} name={nm!r} type={typ!r}")

    print("\n=== Node structure ===")
    nodes = page.locator(".react-flow__node").all()
    print(f"Total nodes: {len(nodes)}")
    # Get first visible node
    for n in nodes[:3]:
        cls = n.get_attribute("class")
        txt = n.inner_text()[:80]
        print(f"  class={cls!r} text={txt!r}")

    page.screenshot(path="D:/UnionAgents/_canvas_full.png", full_page=True)
    browser.close()
