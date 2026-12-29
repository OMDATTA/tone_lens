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
    if os.getenv("UPDATE_PREVIEW"):
        page.screenshot(path='docs/preview.png',full_page=True)
    requests=[]
    def compare(route):
        requests.append(route.request.post_data_json)
        route.fulfill(json={'sentiment':{'label':'Positive','scores':[.1,.2,.7]},
                            'sarcasm':{'label':'Sarcastic','scores':[.2,.8],'threshold':.6}})
    page.route('**/api/compare',compare)
    page.click('#run')
    assert not requests
    page.click('#remote')
    page.wait_for_selector('#comparison:has-text("BERTweet")')
    assert requests==[{'text':page.input_value('#input')}]
    page.fill('#input','A different message')
    assert not page.inner_text('#comparison')
    page.unroute('**/api/compare')
    page.route('**/api/compare',lambda route:route.fulfill(status=503))
    page.click('#remote')
    page.wait_for_selector('#comparison:has-text("not configured")')
    assert page.is_enabled('#run')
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
    for width in [2560,1920,1440,1024,901,900,768,390,320]:
        page.set_viewport_size({'width':width,'height':820})
        for title in ['Analyzer','Model report','Case study','Batch review']:
            page.get_by_role('button',name=title,exact=True).click()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),title
            if width > 900:
                bounds = page.locator('main section:not([hidden]) article:visible').evaluate_all(
                    'els => els.map(el => el.getBoundingClientRect()).map(r => [r.left,r.right])')
                assert min(left for left,right in bounds)==0, (width,title)
                assert max(right for left,right in bounds)==width, (width,title)
    page.set_input_files('#file',{'name':'input.csv','mimeType':'text/csv','buffer':b'text,id\n"great, thanks",1\n"=1+1",2\n'})
    page.wait_for_function("document.querySelector('#batch').value.length>0")
    page.select_option('#batchDomain','film')
    page.click('#scan')
    assert '2 analyzed' in page.inner_text('#summary')
    assert page.locator('#rows tr').count()==3
    page.check('#flagged')
    assert 'No flag' not in page.inner_text('#rows')
    page.uncheck('#flagged')
    assert page.locator('#rows tr').count()==3
    assert page.url.endswith('#batch-review')
    with page.expect_download() as dl:
        page.click('#download')
    assert "'=1+1" in dl.value.path().read_text()
    assert 'mood_13' in dl.value.path().read_text() and 'film' in dl.value.path().read_text()
    assert not errors,errors
    browser.close()
    print('Browser checks passed')
