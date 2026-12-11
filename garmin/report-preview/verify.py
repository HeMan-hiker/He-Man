#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""월간 리포트 카드 프리뷰 390x844 검증 + 스크린샷."""
import os, json, time
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = "file://" + os.path.join(HERE, "index.html")
OUT = os.path.join(HERE, "shots")
os.makedirs(OUT, exist_ok=True)

rep = {}
with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                         is_mobile=True, has_touch=True, locale="ko-KR")
    pg = ctx.new_page()
    pg.goto(URL, wait_until="networkidle")
    pg.wait_for_timeout(700)

    rep["scroll"] = pg.evaluate("({h:document.documentElement.scrollHeight, iw:window.innerWidth, ih:window.innerHeight})")
    rep["deck"] = pg.evaluate("""() => {
      const d=document.getElementById('deck'); const r=d.getBoundingClientRect();
      const front=document.querySelector('.card.front').getBoundingClientRect();
      const c=document.querySelector('.card.front .shot img');
      return {deck:[r.x,r.y,r.width,r.height], front:[front.x,front.y,front.width,front.height],
              imgNatural:[c.naturalWidth,c.naturalHeight], imgBox:[c.clientWidth,c.clientHeight],
              count:document.getElementById('cur').textContent, fill:document.getElementById('fill').style.width};
    }""")
    pg.screenshot(path=os.path.join(OUT, "01-first.png"))

    # 스와이프 (마우스 드래그 = pointer 이벤트)
    box = pg.evaluate("() => {const r=document.querySelector('.card.front').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}")
    y = box["y"] + box["h"] * 0.5
    x0 = box["x"] + box["w"] * 0.8
    pg.mouse.move(x0, y)
    pg.mouse.down()
    for i in range(1, 13):
        pg.mouse.move(x0 - i * 12, y + i * 1.2)
        pg.wait_for_timeout(12)
    pg.mouse.up()
    pg.wait_for_timeout(700)
    rep["after-swipe"] = pg.evaluate("({count:document.getElementById('cur').textContent, fill:document.getElementById('fill').style.width, front:document.querySelector('.card.front h2').textContent})")
    pg.screenshot(path=os.path.join(OUT, "02-after-swipe.png"))

    # 한 장 더
    pg.mouse.move(x0, y); pg.mouse.down()
    for i in range(1, 13):
        pg.mouse.move(x0 - i * 14, y); pg.wait_for_timeout(10)
    pg.mouse.up()
    pg.wait_for_timeout(700)
    rep["swipe2"] = pg.evaluate("({count:document.getElementById('cur').textContent, fill:document.getElementById('fill').style.width, front:document.querySelector('.card.front h2').textContent})")
    pg.screenshot(path=os.path.join(OUT, "03-third.png"))

    # 되돌아가기 (오른쪽 드래그)
    pg.mouse.move(x0 - 120, y); pg.mouse.down()
    for i in range(1, 12):
        pg.mouse.move(x0 - 120 + i * 14, y); pg.wait_for_timeout(10)
    pg.mouse.up()
    pg.wait_for_timeout(700)
    rep["swipe-back"] = pg.evaluate("({count:document.getElementById('cur').textContent, fill:document.getElementById('fill').style.width, front:document.querySelector('.card.front h2').textContent})")
    pg.screenshot(path=os.path.join(OUT, "04-back.png"))

    # 상세 시트
    pg.click(".card.front .more")
    pg.wait_for_timeout(500)
    rep["sheet"] = pg.evaluate("({open:document.getElementById('sheet').classList.contains('open'), title:document.getElementById('sTitle').textContent, link:document.getElementById('sLink').href})")
    pg.screenshot(path=os.path.join(OUT, "05-sheet.png"))
    pg.click("#sClose")
    pg.wait_for_timeout(400)

    # 마지막 카드까지
    for _ in range(10):
        pg.keyboard.press("ArrowRight")
        pg.wait_for_timeout(420)
    rep["wrap-end"] = pg.evaluate("({count:document.getElementById('cur').textContent, fill:document.getElementById('fill').style.width, front:document.querySelector('.card.front h2').textContent})")
    pg.screenshot(path=os.path.join(OUT, "06-wrap.png"))

    # 데스크톱 뷰
    ctx2 = br.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=1, locale="ko-KR")
    pg2 = ctx2.new_page()
    pg2.goto(URL, wait_until="networkidle")
    pg2.wait_for_timeout(600)
    pg2.screenshot(path=os.path.join(OUT, "07-desktop.png"))

    # 콘솔 오류 수집
    br.close()

print(json.dumps(rep, ensure_ascii=False, indent=2))
