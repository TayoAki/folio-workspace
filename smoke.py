from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
with sync_playwright() as w:
    browser=w.chromium.launch(args=['--no-sandbox'])
    p=browser.new_page()
    p.set_default_timeout(2500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(sys.argv[1] if len(sys.argv)>1 else Path('web/index.html').resolve().as_uri())
    click=lambda a:p.locator('[data-act="'+a+'"]:visible').first.click()
    p.wait_for_selector('#title')
    cell=p.get_by_label('B1',exact=True)
    cell.fill('20000')
    cell.press('Enter')
    assert '$39,000' in p.locator('.slide').inner_text()
    click('simulate')
    p.locator('#amount').fill('30000')
    assert '$49,000' in p.locator('#impact').inner_text()
    click('close')
    p.reload()
    p.wait_for_selector('.slide')
    assert '$39,000' in p.locator('.slide').inner_text()
    click('present')
    p.keyboard.press('ArrowRight')
    assert 'Operating expenses' in p.locator('dialog').inner_text()
    click('close')
    click('new')
    p.locator('#title').fill('Demo')
    p.locator('.prose').press('/')
    click('sheet')
    assert p.get_by_label('D3',exact=True).input_value()=='$40'
    click('import')
    p.locator('input[type=file]').set_input_files('test.pptx')
    p.wait_for_selector('.slide')
    assert 'Folio deck test' in p.locator('.slide').inner_text()
    assert not errors,errors
    print('Browser checks passed')
