import {test, expect} from "@playwright/test";

for (const {viewport, fallback} of [
  {viewport:{width:320,height:568}},
  {viewport:{width:568,height:320}},
  {viewport:{width:844,height:390}},
  {viewport:{width:568,height:320},fallback:true},
]) {
  test("Dès la première partie, objectif et manque sont visibles avant les choix secondaires · "+viewport.width+(fallback?" · fonte agrandie":""), async ({browser,baseURL}, info) => {
    const page=await browser.newPage({viewport,hasTouch:true,isMobile:true});
    try {
      await page.goto(baseURL);
      if(fallback) await page.addStyleTag({ content:
        'dialog > h2 { font-family: "DejaVu Sans", sans-serif; font-size: 26px; line-height: 1.25; }' +
        'dialog > article { font-family: "DejaVu Sans", sans-serif; font-size: 16px; letter-spacing: 0.02em; }' +
        'dialog > article button { font-family: "DejaVu Sans", sans-serif; font-size: 16px; }',
      });
      expect(await page.evaluate(()=>localStorage.getItem("little-god-v1"))).toBeNull();
      await page.getByRole("button",{name:"Nouvelle partie",exact:true}).tap();
      await page.locator("#pause").tap();
      await page.locator("#village").tap();
      const dlg=page.getByRole("dialog");
      const article=dlg.locator("article");
      const txt=await article.innerText();
      expect(txt.indexOf("Former un hameau")).toBeGreaterThanOrEqual(0);
      expect(txt.indexOf("5 bois et 2 pierres")).toBeGreaterThanOrEqual(0);
      expect(txt).toContain("Champ d’abord pour les vivres");
      expect(txt.indexOf("5 bois et 2 pierres")).toBeLessThan(txt.indexOf("Champ d’abord pour les vivres"));
      const onscreen=await article.evaluate(el=>{
        const lengths={};
        const box=el.getBoundingClientRect();
        const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        let node;
        while(node=walker.nextNode()){
          for(const text of ["Former un hameau","5 bois et 2 pierres"]){
            const start=node.textContent.indexOf(text);
            if(start<0)continue;
            const range=document.createRange();
            range.setStart(node,start);
            range.setEnd(node,start+text.length);
            lengths[text]=[...range.getClientRects()].every(r=>r.top>=box.top-1&&r.bottom<=box.bottom+1&&r.left>=box.left-1&&r.right<=box.right+1);
          }
        }
        return {lengths,scroll:el.scrollTop};
      });
      expect(onscreen).toEqual({lengths:{"Former un hameau":true,"5 bois et 2 pierres":true},scroll:0});
      await expect(dlg.getByRole("button",{name:"Retour"})).toBeInViewport({ratio:1});
      const choice=dlg.getByRole("button",{name:"4e maison d’abord"});
      await expect(choice).toBeInViewport({ratio:1});
      const explanation=dlg.locator(".modal-lead > p");
      await expect(explanation).toBeInViewport({ratio:1});
      const measureTarget = el=>{
        const {height,width,x,y}=el.getBoundingClientRect();
        const article=el.closest("article");
        const box=article.getBoundingClientRect();
        return {
          size:height>=44&&width>=44,
          inside:y>=box.top-1&&y+height<=box.bottom+1,
          hit:el.contains(document.elementFromPoint(x+width/2,y+height/2)),
          scroll:article.scrollTop,
          x:x+width/2,y:y+height/2,
        };
      };
      const physical=await choice.evaluate(measureTarget);
      expect(physical).toMatchObject({size:true,inside:true,hit:true,scroll:0});
      await page.screenshot({path:info.outputPath("priorite-village.png")});
      await page.touchscreen.tap(physical.x,physical.y);
      await expect(dlg).toBeHidden();
      await page.locator("#village").tap();
      const reverse=dlg.getByRole("button",{name:"Revenir au champ d’abord"});
      await expect(reverse).toBeInViewport({ratio:1});
      await expect(dlg.locator(".modal-lead > p")).toBeInViewport({ratio:1});
      await expect(dlg.getByRole("button",{name:"Retour"})).toBeInViewport({ratio:1});
      const undo=await reverse.evaluate(measureTarget);
      expect(undo).toMatchObject({size:true,inside:true,hit:true,scroll:0});
      if(fallback) await page.screenshot({path:info.outputPath("priorite-village-retour.png")});
      await page.touchscreen.tap(undo.x,undo.y);
      await expect(dlg).toBeHidden();
      expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("little-god-v1")).harborFirst)).toBeFalsy();
    } finally {await page.close();}
  });
}
