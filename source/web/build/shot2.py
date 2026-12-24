from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':390,'height':844}); logs=[]
    pg.on('pageerror',lambda e:logs.append('ERR '+str(e)))
    pg.goto('file:///tmp/full.html'); pg.wait_for_timeout(1500)
    pg.click('#go'); pg.wait_for_timeout(3000)
    pg.screenshot(path='/tmp/a1.png')
    for i in range(25):
        n=pg.locator('.opt').count()
        if n: pg.locator('.opt').first.click(); pg.wait_for_timeout(700)
    pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/a2.png')
    print(logs, pg.evaluate("G.round+' '+(G.pending&&G.pending.kind)")); b.close()
