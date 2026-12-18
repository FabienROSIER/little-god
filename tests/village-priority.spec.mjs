import {test, expect} from "@playwright/test";

for (const viewport of [{width:320,height:568},{width:568,height:320}]) {
  test("Dès la première partie, objectif et manque sont visibles avant les choix secondaires · "+viewport.width, async ({browser,baseURL}, info) => {
    const page=await browser.newPage({viewport,hasTouch:true,isMobile:true});
    try {
      await page.goto(baseURL);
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
      await expect(dlg.getByRole("button",{name:"4e maison d’abord"})).toBeInViewport({ratio:1});
      await page.screenshot({path:info.outputPath("priorite-village.png")});
    } finally {await page.close();}
  });
}
