// Run against the loopback development database only. No writes except login.
const puppeteer = require(process.env.PUPPETEER_PATH || 'puppeteer-core');
const fs = require('node:fs');
(async () => {
  const mode = process.argv[2] || 'after';
  const browser = await puppeteer.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,defaultViewport:{width:1440,height:960}});
  const result={browser:await browser.version(),attempts:[],tiles:[]};
  const dir='docs/admin-evidence';fs.mkdirSync(dir,{recursive:true});
  try {for(let i=0;i<3;i++) {
    const ctx=await browser.createBrowserContext(); const p=await ctx.newPage();p.setDefaultTimeout(25000);
    p.on('requestfailed',r=>{if(r.url().includes('tile.openstreetmap'))result.tiles.push(r.failure().errorText)});
    p.on('response',r=>{if(r.url().includes('tile.openstreetmap') && !result.tiles.includes(r.status()))result.tiles.push(r.status())});
    const row={};result.attempts.push(row);let t=Date.now();await p.goto('http://127.0.0.1:3107/admin/',{waitUntil:'domcontentloaded',timeout:90000});
    await p.type('#login_identifier','admin@masari.ye');await p.type('#password','Password@123'); await p.click('#login-btn');await p.waitForFunction(()=>/^\d+$/.test(document.querySelector('#kpi-passengers')?.textContent));row.coldToKpiMs=Date.now()-t;
    if(mode==='after'&&!i){await p.screenshot({path:`${dir}/dashboard.png`});await p.$eval('#live-map-container',e=>e.scrollIntoView());await p.screenshot({path:`${dir}/map.png`});}
    await p.click('[data-page=rides]');await p.waitForSelector('#rides-table-body button');
    t=Date.now();if(mode==='after'){await p.type('#ride-lookup','2');await p.click('#open-ride')}else{const b=await p.$('#rides-table-body tr button');await b.click()};await p.waitForSelector('#modal-overlay:not(.hidden)');row.detailMs=Date.now()-t;
    row.detail=(await p.$eval('#modal-overlay',e=>e.innerText)).replace(/\b\d{9,}\b/g,'•••');if(mode==='after'&&!i)await p.screenshot({path:`${dir}/ride.png`});
    await ctx.close();
  }}catch(e){result.error=e.message;process.exitCode=1}finally{fs.writeFileSync(`${dir}/${mode}.json`,JSON.stringify(result,null,2));await browser.close()}
})();
