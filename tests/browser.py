"""Run with a local web server on port 8095 and Playwright installed."""
from playwright.sync_api import sync_playwright
import os, json, csv
from pathlib import Path
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1400,'height':1140})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/api/compare',lambda route:route.fulfill(json={'configured':True}))
    page.goto('http://localhost:8095')
    page.wait_for_selector('#run:enabled',timeout=30000)
    assert 'Possible sarcasm' in page.inner_text('#result')
    Path('docs').mkdir(exist_ok=True)
    if os.getenv("UPDATE_PREVIEW"):
        page.emulate_media(reduced_motion='reduce')
        page.evaluate('document.fonts.ready')
        block = page.locator('#evidence').bounding_box()
        page.set_viewport_size({'width':1260,'height':920})
        preview_height=int(page.locator('#evidence').bounding_box()['y'])
        page.screenshot(path='public/preview.png',clip={'x':0,'y':0,'width':1260,'height':preview_height})
        page.set_viewport_size({'width':1400,'height':1140})
        page.screenshot(path='docs/preview.png',clip={'x':0,'y':0,'width':1400,'height':int(block['y']+block['height'])})
    page.emulate_media(color_scheme='dark',reduced_motion='reduce')
    def theme(name):
        page.wait_for_selector(f'html[data-theme="{name}"]')
    theme('night')
    if os.getenv('UPDATE_PREVIEW'):
        page.screenshot(path='docs/night.png',clip={'x':0,'y':0,'width':1400,'height':int(block['y']+block['height'])})
    page.click('.wordnote')
    assert '93.5% → 16.7%' in page.inner_text('.experiment')
    page.get_by_role('radio',name='Day mode').check()
    theme('day')
    page.reload()
    page.wait_for_selector('#run:enabled')
    theme('day')
    page.get_by_role('radio', name='Night mode').check()
    page.emulate_media(color_scheme='light',reduced_motion='reduce')
    theme('night')
    assert page.evaluate("getComputedStyle(document.querySelector('#analyzer')).animationName")=='none'
    assert page.evaluate("getComputedStyle(document.documentElement).colorScheme")=='dark'
    page.get_by_role('radio',name='Use system theme').check()
    theme('day')
    page.emulate_media(color_scheme='dark',reduced_motion='no-preference')
    theme('night')
    original=page.input_value('#input')
    page.locator('.term[data-term="amazing"]').first.click()
    assert '93.5% → 16.7%' in page.inner_text('.experiment')
    assert page.input_value('#input')==original
    with page.expect_download() as analysis:
        page.click('#save')
    saved=json.loads(analysis.value.path().read_text())
    assert saved['experiment']['removed']=='amazing' and len(saved['models'])==6
    page.emulate_media(media='print')
    assert page.inner_text('#printed')==original
    assert not page.is_visible('.remote')
    page.emulate_media(media='screen')
    page.get_by_text('Reset experiment').click()
    assert not page.is_visible('.experiment')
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
    page.get_by_role('button',name='Model report').click()
    assert '74 of 371' in page.inner_text('.finding')
    page.locator('#cutoff').press('End')
    assert 'No posts were flagged' in page.inner_text('.finding')
    page.get_by_text('Reset cutoff',exact=True).click()
    page.select_option('[aria-label="Sarcasm evaluation split"]','validation')
    assert '64 of 177' in page.inner_text('.finding')
    with page.expect_download() as curve:
        page.get_by_text('Export curve',exact=True).click()
    assert len(curve.value.path().read_text().splitlines())==20
    for task,size in [('sentiment',3),('food',3),('film',3),('emotion',6),('mood',13),('sarcasm',2)]:
        page.select_option('#task',task)
        assert page.locator('#matrix td').count()==size*size
        assert page.locator('#classes tbody tr').count()==size
    page.check('#normalize')
    assert '37.0%' in page.inner_text('#matrix')
    with page.expect_download() as metrics:
        page.click('#classCSV')
    assert len(metrics.value.path().read_text().splitlines())==3
    page.get_by_role('button',name='Case study').click()
    page.check('#share')
    page.locator('.hour:visible').first.click()
    with page.expect_download() as day:
        page.click('#hourlyCSV')
    assert len(day.value.path().read_text().splitlines())==page.locator('#chart .hour').count()+1
    assert page.locator('.hour').count()>0
    page.get_by_role('button',name='Analyzer').click()
    page.click('#clear')
    page.fill('#input','@USER')
    page.click('#run')
    assert 'No recognized' in page.inner_text('#result')
    for width in [2560,1920,1440,1024,901,900,768,390,320]:
        page.set_viewport_size({'width':width,'height':820})
        for title in ['Analyzer','Model report','Case study','Pair test','Passages','Batch review']:
            page.get_by_role('button',name=title,exact=True).click()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),title
            if width > 900:
                bounds = page.locator('main section:not([hidden]) article:visible').evaluate_all(
                    'els => els.map(el => el.getBoundingClientRect()).map(r => [r.left,r.right])')
                assert min(left for left,right in bounds)==0, (width,title)
                assert max(right for left,right in bounds)==width, (width,title)
    page.click('[data-page=passages]')
    page.fill('#passages textarea','I love this! I hate this.')
    page.get_by_text('Read passage',exact=True).click()
    assert page.locator('.sentences button').count()==2
    page.locator('.sequence button').last.click()
    assert 'I hate this.' in page.inner_text('.excerpt')
    with page.expect_download() as passage:
        page.locator('#passages').get_by_text('Export CSV',exact=True).click()
    assert len(passage.value.path().read_text().splitlines())==3
    page.click('[data-page=pair-test]')
    page.get_by_text('Compare pair',exact=True).click()
    page.wait_for_selector('.shift')
    page.select_option('[aria-label="Inspect model"]','mood')
    assert page.locator('.shift').count()==14
    with page.expect_download() as pair:
        page.get_by_text('Export all scores').click()
    assert len(pair.value.path().read_text().splitlines())==31
    page.get_by_label('Message B',exact=True).fill('Revised text')
    assert not page.is_visible('.shift')
    page.click('[data-page=batch-review]')
    page.click('#sample')
    assert '5 analyzed' in page.inner_text('#summary')
    page.locator('#rows select').first.select_option('Negative')
    page.check('#disagree')
    assert page.locator('#rows tbody tr').count()==1
    with page.expect_request('**/api/evaluate') as evaluation:
        page.get_by_text('Evaluate labels',exact=True).click()
    assert evaluation.value.post_data_json=={'matrix':[[0,0,1],[0,0,0],[0,0,0]]}
    page.wait_for_selector('.audit-table')
    page.locator('[data-page=batch-review]').press('ArrowRight')
    page.wait_for_selector('#model-report')
    page.go_back()
    page.wait_for_selector('.audit-table')
    assert page.locator('#rows select').first.input_value()=='Negative'
    page.locator('#rows select').first.select_option('Positive')
    assert not page.is_visible('.audit-table')
    page.uncheck('#disagree')
    page.fill('#search','meeting')
    assert page.locator('#rows tbody tr').count()==1
    page.set_input_files('#file',{'name':'input.csv','mimeType':'text/csv','buffer':b'text,id\n"great, thanks",1\n"=1+1",2\n'})
    page.wait_for_function("document.querySelector('#batch').value.length>0")
    page.select_option('#batchDomain','film')
    page.click('#scan')
    assert '2 analyzed' in page.inner_text('#summary')
    assert page.locator('#rows tr').count()==3
    page.locator('#rows select').first.select_option('Negative')
    page.check('#pending')
    assert page.locator('#rows tbody tr').count()==1
    page.uncheck('#pending')
    page.check('#flagged')
    assert 'No flag' not in page.inner_text('#rows')
    page.uncheck('#flagged')
    assert page.locator('#rows tr').count()==3
    assert page.url.endswith('#batch-review')
    with page.expect_download() as dl:
        page.click('#download')
    assert "'=1+1" in dl.value.path().read_text()
    assert 'mood_13' in dl.value.path().read_text() and 'film' in dl.value.path().read_text()
    rows=list(csv.DictReader(dl.value.path().open(encoding='utf-8-sig')))
    assert len(rows)==2 and rows[0]['human_sentiment']=='Negative'
    page.fill('#batch','\n'.join('great '+str(i) for i in range(55)))
    page.click('#scan')
    page.wait_for_selector('.pager')
    page.get_by_text('Next',exact=True).click()
    assert page.locator('#rows tbody tr').count()==5
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.unroute('**/api/compare')
    page.route('**/api/compare',lambda route:route.fulfill(json={'configured':False}))
    page.reload()
    page.wait_for_selector('#scan:enabled')
    assert page.input_value('#batch')==''
    page.get_by_role('button',name='Analyzer').click()
    assert not page.is_visible('.remote')
    assert not page.is_visible('#remote')
    assert not errors,errors
    browser.close()
    print('Browser checks passed')
