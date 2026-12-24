import {execFile} from 'node:child_process'
import {access,mkdtemp,rmdir,unlink,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const fontPath=join(process.env.WINDIR||'C:\\Windows','Fonts','simkai.ttf')
const graphemes=new Intl.Segmenter('zh',{granularity:'grapheme'})
const paperWidth=1024,margin=54,usableWidth=paperWidth-margin*2
let rendererReady

function wrap(text,size){
 const lines=[]
 for(const paragraph of text.split(/\r\n?|\n/u)){
  let line='',width=0
  for(const {segment} of graphemes.segment(paragraph)){
   const advance=size*(/^[ a-z0-9.,!?;:'"-]$/iu.test(segment)?0.72:1)
   if(width+advance>usableWidth&&line){
    lines.push(line.trimEnd())
    line=''
    width=0
   }
   if(!line&&segment===' ')continue
   line+=segment
   width+=advance
  }
  lines.push(line.trimEnd())
 }
 return lines
}

export function planStoryLayout(story){
 const layout=(text,size)=>{
  const lines=wrap(text,size)
  const lineSpacing=Math.round(size*0.37)
  const height=margin+(size+lineSpacing)*lines.length+16
  return {text:lines.join('\n'),size,lineSpacing,reserve:Math.ceil(height*100/paperWidth)}
 }
 for(const size of [54,48,42,36,32,28,26]){
  const plan=layout(story,size)
  if(plan.reserve<=42)return plan
 }
 return layout(story.replace(/\r\n?|\n/gu,' '),26)
}

function ffmpeg(args,{cwd,input}={}){
 return new Promise((resolve,reject)=>{
  const child=execFile('ffmpeg.exe',args,{cwd,encoding:'buffer',windowsHide:true,timeout:30000,maxBuffer:16000000},
   (error,output)=>error?reject(error):resolve(output))
  child.stdin.on('error',()=>{})
  child.stdin.end(input)
 })
}

export function prepareStoryRenderer(){
 rendererReady??=(async()=>{
  await access(fontPath)
  const result=await ffmpeg(['-hide_banner','-h','filter=drawtext'])
  if(!result.includes('Filter drawtext'))throw Error('drawtext unavailable')
 })().catch(()=>{
  rendererReady=undefined
  throw Error('课堂楷体排版暂不可用，请老师检查本机的楷体和 FFmpeg')
 })
 return rendererReady
}

export async function placeStoryText(art,layout){
 const folder=await mkdtemp(join(tmpdir(),'yaya-story-'))
 const textFile=join(folder,'story.txt')
 const font=fontPath.replaceAll('\\','/').replace(':','\\:')
 const filter=[
  'drawtext=fontfile=\''+font+'\'',
  'textfile=story.txt','expansion=none','box=0',
  'fontcolor=0x42291E','bordercolor=0x42291E','borderw=1',
  'fontsize=w*'+layout.size+'/1024','line_spacing='+layout.lineSpacing,
  'x=w*0.053','y=h*0.052'
 ].join(':')
 try{
  await writeFile(textFile,layout.text,'utf8')
  return await ffmpeg(['-hide_banner','-loglevel','error','-nostdin','-i','pipe:0','-vf',filter,
   '-frames:v','1','-threads','1','-c:v','png','-f','image2pipe','pipe:1'],{cwd:folder,input:art})
 }finally{
  await unlink(textFile).catch(()=>{})
  await rmdir(folder).catch(()=>{})
 }
}
