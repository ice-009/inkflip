import {chromium,webkit} from 'playwright'
import {PDFDocument,rgb} from 'pdf-lib'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {readFile} from 'node:fs/promises'
const server=spawn('python3',['-m','http.server','8713','--bind','127.0.0.1','--directory','dist'])
let browser
try{
  browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({channel:'chromium'})
  const p=await browser.newPage({viewport:{width:+process.env.WIDTH||820,height:+process.env.HEIGHT||1000},hasTouch:true,isMobile:true})
  p.setDefaultTimeout(10000)
  p.on('pageerror',console.error)
  p.on('console',m=>console.log(m.text()))
  await p.goto(process.env.SITE||'http://127.0.0.1:8713/')
  const checkWidth=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await checkWidth()
  if(process.env.SHOTS)await p.screenshot({path:'/tmp/home'+process.env.WIDTH+'.png',fullPage:true})
  const pdf=await PDFDocument.create()
  const png=await p.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=c.height=100
    const ctx=c.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,100,100)
    ctx.fillStyle='#000080'
    ctx.fillRect(20,20,60,60)
    return c.toDataURL()
  })
  const img=await pdf.embedPng(png)
  const page=pdf.addPage([400,500])
  page.drawText('A dark reading copy',{x:20,y:440,size:28})
  page.drawImage(img,{x:20,y:280,width:100,height:100})
  page.drawRectangle({x:200,y:280,width:100,height:100,color:rgb(0,0,0)})
  pdf.addPage([400,500]).drawImage(img,{x:0,y:0,width:400,height:500})
  await p.setInputFiles('#file',{name:'sample.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())})
  await p.waitForFunction(()=>document.querySelector('#preview').width===1000)
  const colors=()=>p.evaluate(()=>[[10,10],[30,130],[70,170],[250,170]].map(([x,y])=>[...document.querySelector('#preview').getContext('2d').getImageData(x*2.5,y*2.5,1,1).data].slice(0,3)))
  const black=[0,0,0],white=[255,255,255],navy=[0,0,128]
  assert.deepEqual(await colors(),[black,white,navy,white])
  await checkWidth()
  if(process.env.SHOTS)await p.screenshot({path:'/tmp/edit'+process.env.WIDTH+'.png',fullPage:true})
  await p.tap('#protect')
  const r=await p.locator('#stage').boundingBox()
  if(!process.env.WEBKIT){
    const client=await p.context().newCDPSession(p)
    const touch=(type,x,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x:r.x+r.width*x,y:r.y+r.height*y}]:[]})
    await touch('touchStart',.45,.2)
    await touch('touchMove',.8,.5)
    await touch('touchEnd')
  }else{
  await p.mouse.move(r.x+r.width*.45,r.y+r.height*.2)
  await p.mouse.down()
  await p.mouse.move(r.x+r.width*.8,r.y+r.height*.5)
  await p.mouse.up()
  }
  await p.waitForSelector('#undo:enabled')
  assert.deepEqual(await colors(),[black,white,navy,black])
  await p.tap('#next')
  await p.waitForSelector('#prev:enabled')
  assert.deepEqual((await colors())[0],black)
  await p.tap('#save')
  const pending=p.waitForEvent('download')
  await p.tap('#download')
  const result=await pending
  assert.equal(result.suggestedFilename(),'sample-dark.pdf')
  const bytes=await readFile(await result.path())
  assert.equal((await PDFDocument.load(bytes)).getPageCount(),2)
  await p.evaluate(async data=>{
    const reader=await import('./pdf.mjs')
    const pdf=await reader.getDocument({data:new Uint8Array(data)}).promise
    const page=await pdf.getPage(1)
    await page.render({canvasContext:document.querySelector('#preview').getContext('2d'),viewport:page.getViewport({scale:2.5})}).promise
  },[...bytes])
  const actual=await colors()
  assert.ok(actual.flat().every((v,i)=>Math.abs(v-[black,white,navy,black].flat()[i])<5))
  console.log('Verified downloaded PDF',actual)
}finally{
  server.kill()
  await browser?.close()
}
