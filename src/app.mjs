const $=id=>document.getElementById(id)
const copy=$('light').cloneNode(true)
copy.removeAttribute('id')
copy.classList.add('dark')
copy.setAttribute('aria-hidden','true')
$('sample').append(copy)
$('compare').oninput=e=>$('sample').style.setProperty('--split',e.target.value+'%')
$('help').onclick=()=>document.querySelector('dialog').showModal()
$('dismiss').onclick=()=>document.querySelector('dialog').close()
$('choose').onclick=()=>$('file').click()
$('file').onchange=e=>openFile(e.target.files[0])
for(const name of ['dragover','dragleave','drop'])$('drop').addEventListener(name,e=>{
  e.preventDefault()
  $('drop').classList.toggle('over',name==='dragover')
  if(name==='drop')openFile(e.dataTransfer.files[0])
})
let pdf, number=1, busy=false, cancelled=false, url, start, resultFile
const areas=new Map()
const status=message=>$('status').textContent=message
const invalidate=()=>{
  if(url)URL.revokeObjectURL(url)
  url=null
  resultFile=null
  $('share').hidden=true
  $('download').hidden=true
  $('save').hidden=false
}
function lock(value){
  busy=value
  for(const el of document.querySelectorAll('#editor button:not(#cancel),#editor input,select,#choose'))el.disabled=value
  if(!value && pdf){
    $('prev').disabled=number===1
    $('next').disabled=number===pdf.numPages
    $('undo').disabled=!areas.get(number)?.length
  }
}
async function openFile(file){
  if(!file||busy)return
  lock(true)
  status('Opening PDF…')
  try{
    const reader=await import('./pdf.mjs')
    reader.GlobalWorkerOptions.workerSrc='./pdf.worker.mjs'
    pdf=await reader.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,cMapUrl:'./cmaps/',cMapPacked:true,standardFontDataUrl:'./standard_fonts/'}).promise
    $('filename').textContent=file.name
    $('count').textContent=$('page').max=pdf.numPages
    $('home').hidden=true
    $('editor').hidden=false
    number=1
    await preview()
    scrollTo(0,0)
  }catch(e){
    status(e.name==='PasswordException'?'Unlock the PDF before opening it here.':'Could not open this file. Try a valid PDF in a recent browser.')
    console.error(e)
  }finally{lock(false);$('file').value=''}
}
$('close').onclick=()=>{
  drawing(false)
  invalidate()
  areas.clear()
  pdf.destroy()
  pdf=null
  $('preview').width=0
  $('editor').hidden=true
  $('home').hidden=false
  $('original').checked=false
  $('mode').value='smart'
  status('')
}
// Record the destination of each bitmap, including the current page transform.
function watchImages(ctx,rectangles){
  const draw=ctx.drawImage
  ctx.drawImage=function(image,...args){
    const [x,y,w,h]=args.length===2?[...args,image.width,image.height]:args.slice(-4)
    const matrix=this.getTransform()
    const pts=[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([x,y])=>matrix.transformPoint({x,y}))
    const xs=pts.map(p=>p.x), ys=pts.map(p=>p.y)
    const left=Math.max(0,Math.min(...xs)), top=Math.max(0,Math.min(...ys))
    const width=Math.min(this.canvas.width,Math.max(...xs))-left
    const height=Math.min(this.canvas.height,Math.max(...ys))-top
    if(width>0&&height>0)rectangles.push([left,top,width,height])
    return draw.call(this,image,...args)
  }
}
function convert(ctx,rectangles,mode){
  const {width,height}=ctx.canvas
  const pixels=ctx.getImageData(0,0,width,height)
  const data=pixels.data
  const keep=new Uint8Array(width*height)
  for(const [x,y,w,h] of rectangles){
    for(let row=Math.floor(y);row<Math.min(height,Math.ceil(y+h));row++)
      keep.fill(1,row*width+Math.floor(x),row*width+Math.min(width,Math.ceil(x+w)))
  }
  for(let i=0;i<data.length;i+=4){
    if(keep[i/4])continue
    const r=data[i],g=data[i+1],b=data[i+2]
    const spread=Math.max(r,g,b)-Math.min(r,g,b)
    if(mode==='all'||spread<14){
      data[i]=255-r;data[i+1]=255-g;data[i+2]=255-b
    }else{
      const light=.213*r+.715*g+.072*b
      if(light<130){
        const mix=(130-light)/(255-light)
        data[i]+=mix*(255-r);data[i+1]+=mix*(255-g);data[i+2]+=mix*(255-b)
      }
    }
  }
  ctx.putImageData(pixels,0,0)
}
async function render(n,original=false){
  const page=await pdf.getPage(n)
  const base=page.getViewport({scale:1})
  const viewport=page.getViewport({scale:Math.min(2.5,3000/Math.max(base.width,base.height))})
  const canvas=document.createElement('canvas')
  canvas.width=Math.ceil(viewport.width)
  canvas.height=Math.ceil(viewport.height)
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  const images=[]
  watchImages(ctx,images)
  try{
    await page.render({canvasContext:ctx,viewport}).promise
    const mode=$('mode').value
    const scan=([x,y,w,h])=>w*h>canvas.width*canvas.height*.85
    const protectedAreas=mode==='smart'?images.filter(r=>!scan(r)):[]
    for(const [x,y,w,h] of areas.get(n)||[])protectedAreas.push([x*canvas.width,y*canvas.height,w*canvas.width,h*canvas.height])
    if(!original)convert(ctx,protectedAreas,mode)
    return {canvas,base,large:images.some(scan)}
  }finally{page.cleanup()}
}
async function preview(n=number){
  lock(true)
  drawing(false)
  status('')
  try{
    const {canvas,large}=await render(n,$('original').checked)
    number=n
    const output=$('preview')
    output.width=canvas.width
    output.height=canvas.height
    output.getContext('2d').drawImage(canvas,0,0)
    canvas.width=0
    $('regions').textContent=(areas.get(n)?.length||0)+' protected on this page'
    $('hint').textContent={
      smart:large?'Large image detected. Images covering over 85% of a page convert like scans. Protect any photos below.':'Embedded pictures keep their colors. Dark colored ink brightens. Check vector charts and scans.',
      scan:'Treat all images as printed pages. Protect photos manually.',
      all:'Every color is inverted except in your marked regions.'
    }[$('mode').value]
  }catch(e){status('Could not render page '+n+'. Try a smaller document.');console.error(e)}
  finally{$('page').value=number;lock(false)}
}
$('prev').onclick=()=>preview(number-1)
$('next').onclick=()=>preview(number+1)
$('page').onchange=e=>preview(Math.min(pdf.numPages,Math.max(1,Math.floor(+e.target.value))))
$('mode').onchange=()=>{invalidate();preview()}
$('original').onchange=()=>preview()
$('undo').onclick=()=>{areas.get(number).pop();invalidate();preview()}
const stage=$('stage')
function drawing(on){
  start=null
  stage.classList.toggle('drawing',on)
  $('protect').textContent=on?'Cancel drawing':'Draw rectangle'
  $('box').hidden=true
}
$('protect').onclick=()=>{
  const on=!stage.classList.contains('drawing')
  drawing(on)
  if(on)stage.scrollIntoView({block:'center'})
}
function point(e){
  const bounds=stage.getBoundingClientRect()
  return [(e.clientX-bounds.x)/bounds.width,(e.clientY-bounds.y)/bounds.height].map(v=>Math.min(1,Math.max(0,v)))
}
function rect(e){
  const [x,y]=point(e),[a,b]=start
  return [Math.min(x,a),Math.min(y,b),Math.abs(x-a),Math.abs(y-b)]
}
stage.onpointerdown=e=>{
  if(busy||!stage.classList.contains('drawing')||!e.isPrimary)return
  stage.setPointerCapture(e.pointerId)
  start=point(e)
}
stage.onpointermove=e=>{
  if(!start||!e.isPrimary)return
  $('box').hidden=false
  rect(e).forEach((v,i)=>$('box').style[['left','top','width','height'][i]]=v*100+'%')
}
stage.onpointercancel=()=>drawing(false)
stage.onpointerup=e=>{
  if(!start||!e.isPrimary)return
  const region=rect(e)
  drawing(false)
  if(region[2]<.005||region[3]<.005)return
  areas.set(number,[...areas.get(number)||[],region])
  $('original').checked=false
  invalidate()
  preview()
}
$('cancel').onclick=()=>cancelled=true
$('save').onclick=async()=>{
  lock(true)
  drawing(false)
  cancelled=false
  $('cancel').hidden=false
  try{
    const out=await PDFLib.PDFDocument.create()
    for(let n=1;n<=pdf.numPages;n++){
      $('save').textContent='Converting '+n+' / '+pdf.numPages
      const {canvas,base}=await render(n)
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.95))
      canvas.width=0
      if(cancelled)return
      const image=await out.embedJpg(await blob.arrayBuffer())
      const {width,height}=base
      out.addPage([width,height]).drawImage(image,{x:0,y:0,width,height})
      await image.embed()
    }
    const bytes=await out.save()
    if(cancelled)return
    $('download').download=$('filename').textContent.replace(/\.pdf$/i,'')+'-dark.pdf'
    resultFile=new File([bytes],$('download').download,{type:'application/pdf'})
    url=URL.createObjectURL(resultFile)
    $('download').href=url
    $('download').hidden=false
    $('share').hidden=!navigator.canShare?.({files:[resultFile]})
    $('save').hidden=true
    status('')
  }catch(e){status('Conversion failed. Try fewer pages or a smaller PDF.');console.error(e)}
  finally{lock(false);$('cancel').hidden=true;$('save').textContent='Convert PDF'}
}

$('share').onclick=async()=>{
  try{await navigator.share({files:[resultFile]})}
  catch(error){if(error.name!=='AbortError')status('Sharing unavailable. Use Download PDF instead.')}
}
