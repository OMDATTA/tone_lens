"""Run with a local web server on port 8095 and Playwright installed."""
from playwright.sync_api import sync_playwright
import os
from pathlib import Path
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1400,'height':1030})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://localhost:8095')
    page.wait_for_selector('#run:enabled',timeout=8000)
    assert 'Possible sarcasm' in page.inner_text('#result')
    Path('docs').mkdir(exist_ok=True)
    page.screenshot(path='docs/preview.png',full_page=True)
    page.click('#examples button:text("Film")')
    assert 'Movie word average' in page.inner_text('#insight')
    page.select_option('#domain','food')
    assert page.locator('#insight .cards div').count()==5
    page.get_by_role('button',name='Case study').click()
    assert page.locator('.hour').count()>0
    page.get_by_role('button',name='Analyzer').click()
    page.click('#clear')
    page.fill('#input','@USER')
    page.click('#run')
    assert 'No recognized' in page.inner_text('#result')
    for width in [390,320]:
        page.set_viewport_size({'width':width,'height':820})
        for title in ['Analyzer','Model report','Case study','Batch review']:
            page.get_by_role('button',name=title,exact=True).click()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),title
    page.set_input_files('#file',{'name':'input.csv','mimeType':'text/csv','buffer':b'text,id\n"great, thanks",1\n"=1+1",2\n'})
    page.wait_for_function("document.querySelector('#batch').value.length>0")
    page.select_option('#batchDomain','film')
    page.click('#scan')
    assert '2 analyzed' in page.inner_text('#summary')
    with page.expect_download() as dl:
        page.click('#download')
    assert "'=1+1" in dl.value.path().read_text()
    assert 'mood_13' in dl.value.path().read_text() and 'film' in dl.value.path().read_text()
    assert not errors,errors
    browser.close()
    print('Browser checks passed')
