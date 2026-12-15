
'use strict'

// 草稿只在当前页和当前身份内保留，不随手帖同步。
let feedbackDraft={category:'idea',message:''}
const feedbackTopics={
 idea:['建议','哪一步如果能再省点事就好了？'],
 bug:['遇到问题','刚才做了什么？在哪一步卡住了？'],
 praise:['喜欢的功能','哪一个小功能，帮你省了时间或心力？'],
 other:['其他','还有什么想和我们说的？']
}
const feedbackStates={new:'已收到',doing:'处理中',done:'已处理'}

function feedbackForm(){
 const draft=feedbackDraft
 const choices=Object.entries(feedbackTopics).map(([value,[label]])=>
  `<label><input type="radio" name="category" value="${value}" ${value===draft.category?'checked':''}><span>${label}</span></label>`
 ).join('')
 modal('意见反馈',`<form class="feedback-form">
  <p class="sub">试用时有什么感受？哪怕只是一句话，也能帮我们改进手帖。</p>
  <fieldset class="feedback-topics"><legend>反馈类型</legend>${choices}</fieldset>
  <div class="row"><label for="feedbackText">想说的话</label><span id="feedbackSize" class="meta"></span></div>
  <textarea id="feedbackText" name="message" maxlength="800" rows="4" required aria-describedby="feedbackHint">${escapeText(draft.message)}</textarea>
  <p class="meta" id="feedbackHint">请勿填写客人姓名、联系方式、诊疗信息或账单明细。</p>
  <p class="tip">${account?'提交后，来「我的反馈」查看进度和回复。':'访客也能反馈。访客提交后无法回看或接收回复，如需查看回复请先登录。'}</p>
  <div role="alert" class="err"></div>
  <div class="pair">${account?btn('myFeedback','我的反馈','plain'):''}<button type="submit" class="primary">提交反馈</button></div>
 </form>`)
 const formNode=sheet.querySelector('.feedback-form')
 const {message,category}=formNode.elements
 const error=formNode.querySelector('.err')
 function update(){
  draft.category=category.value
  draft.message=message.value
  message.placeholder=feedbackTopics[draft.category][1]
  get('#feedbackSize').textContent=draft.message.length+' / 800'
  error.textContent=''
 }
 formNode.oninput=update
 update()
 formNode.onsubmit=async event=>{
  event.preventDefault()
  const content=draft.message.trim()
  if(!content){error.textContent='写下一点想法再提交吧。';message.focus();return}
  const controls=sheet.querySelectorAll('button, textarea, input')
  controls.forEach(control=>control.disabled=true)
  const submit=formNode.querySelector('[type=submit]')
  submit.textContent='提交中…'
  error.textContent=''
  sheet.oncancel=event=>event.preventDefault()
  try{
   const result=await api('feedback',{category:draft.category,message:content,member:!!account})
   if(!formNode.isConnected||draft!==feedbackDraft)return
   feedbackDraft={category:'idea',message:''}
   const member=result.member&&account
   modal('意见反馈',`<section class="history-note">
    <div class="soft-lock">${icon('heart',26)}</div>
    <h3>收到了，谢谢你花时间告诉我们。</h3>
    <p class="sub">${member?'之后可以在「意见反馈」里的「我的反馈」查看进度和回复。':'访客反馈已送达，提交后无法回看或接收回复。'}</p>
    <div class="pair">${member?btn('myFeedback','我的反馈','plain'):''}${btn('close','回到手帖','primary')}</div>
   </section>`)
  }catch(err){
   error.textContent=err.message+' 内容还在，可以稍后重试。'
   submit.textContent='重新提交'
  }finally{
   controls.forEach(control=>control.disabled=false)
   sheet.oncancel=null
  }
 }
}

async function myFeedback(){
 if(!account)return
 modal('我的反馈',`<div class="row"><h3>最近的反馈</h3>${btn('feedback','写反馈','text','edit')}</div>
  <div id="feedbackList" aria-live="polite"><p class="sub calm">正在查看进度…</p></div>`)
 const list=get('#feedbackList')
 try{
  const {items}=await api('feedback')
  if(!list.isConnected||!sheet.open)return
  list.innerHTML=items.map(item=>{
   const date=new Date(item.createdAt).toLocaleDateString('zh-CN',{timeZone:'Asia/Tokyo',year:'numeric',month:'long',day:'numeric'})
   const topic=feedbackTopics[item.category]?.[0]||'其他'
   const state=feedbackStates[item.status]||'已收到'
   const reply=item.reply?`<div class="tip"><strong>手帖回复</strong><p>${escapeText(item.reply)}</p></div>`:''
   return `<article class="feedback-item"><div class="row">
    <span class="meta">${escapeText(topic)} · ${escapeText(date)}</span>
    <span class="tag ${item.status==='doing'?'amber':''}">${escapeText(state)}</span></div>
    <p>${escapeText(item.message)}</p>${reply}</article>`
  }).join('')||'<p class="tip calm">还没有反馈。想起哪里用着不顺手，随时来告诉我们。</p>'
 }catch(err){
  list.innerHTML=`<p class="err">${escapeText(err.message)}</p>${btn('myFeedback','重新加载','text')}`
 }
}
