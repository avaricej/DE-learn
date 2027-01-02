import {test} from 'node:test'
import assert from 'node:assert/strict'
import {expressions} from './expressions.mjs'
import {episodesFor} from './shows.mjs'
import {coachPrompt,historyPrompt,languageNotes,nextExcerpt,pastEnglish,phraseOrder,quizScore,sameInterview,validSpeech} from './speech.mjs'
import {unitFor,validEnglish} from './english.mjs'
import {freshPractice,completePractice,draftKey,validPractice} from './practice.mjs'

const units=['One','Two','Three'].map((title,i)=>({guest:'Guest',title,url:'https://example.org/watch?v='+(i===1?'b':'a')+'&t=20s',start:i*10,question:title+'?',example:'An example.'}))
const old=['S14E04','S12E06','S10E08','S09E05','S11E14','S11E13','Chinpokomon'].map(name=>({name,scene:'What?'}))
const episodes=episodesFor(old)
test('three distinct expressions per interview and TV scene, old episode keys retained',()=>{
  assert.equal(expressions.length,90)
  assert.equal(episodes.length,24)
  assert.deepEqual(episodes.slice(0,7).map(x=>x.name),old.map(x=>x.name))
  for(const ep of episodes.slice(7)){
    assert.ok(ep.scene.endsWith('?')&&ep.example&&ep.answer)
    assert.equal(new URL(ep.source).protocol,'https:')
  }
  for(const phrases of [...expressions,...episodes.map(x=>x.phrases)]){
    assert.equal(phrases.length,3)
    assert.ok(phrases.every(pair=>pair.length===2&&pair.every(x=>x.trim())))
    for(const i of [0,1])assert.equal(new Set(phrases.map(p=>p[i])).size,3)
  }
})
test('group by video rather than name and follow timestamps',()=>{
  assert.deepEqual(sameInterview(units,2),[0,2])
  assert.equal(nextExcerpt(units,0),2)
  assert.equal(nextExcerpt(units,2),undefined)
  assert.equal(nextExcerpt(units,1),undefined)
  const byTime=units.map(x=>({...x,start:-x.start}))
  assert.equal(nextExcerpt(byTime,2),0)
})
test('answers survive progress validation, bad choices are rejected',()=>{
  const wordQuiz={answers:[0,2,2],order:phraseOrder()}
  assert.equal(quizScore(wordQuiz),2)
  const lesson={index:0,edition:3,wordQuiz,written:'A valid attempt.',sceneWork:{written:'Another answer.'},showId:7}
  assert.ok(validEnglish(JSON.parse(JSON.stringify(lesson))))
  assert.ok(validEnglish({index:3,edition:3,phrase:'old note'}))
  assert.ok(!validSpeech({wordQuiz:{...wordQuiz,order:[1,1,2]}}))
  assert.ok(!validEnglish({...lesson,wordQuiz:{...wordQuiz,answers:[9]}}))
  assert.ok(!validEnglish({...lesson,sceneWork:{written:[]}}))
})
test('language tips do not reject paraphrases and distinguish look at from look after',()=>{
  assert.match(languageNotes('He looked at him.','',true)[0],/присматривал/)
  assert.deepEqual(languageNotes('He looked after the child.','',true),[])
  assert.deepEqual(languageNotes('He looked at his watch.'),[])
  assert.match(languageNotes('He did not help but she didn’t went home.')[0],/did/)
  assert.match(coachPrompt(units[0],'I got it.'),/I got it/)
})
test('recover earlier interviews from both histories, keep recall separate',()=>{
  const f=freshPractice()
  f.entries=[{kind:'english',date:'2027-01-01',title:'Two',note:'an old expression',ms:1}]
  f.recent.english={id:'1',title:'Two',date:'2027-01-01'}
  const ws={days:{'2027-01-02':{english:{index:0,edition:3,finished:true,phrase:'my note'}},
    '2027-01-03':{english:{index:2,edition:3,finished:false}}}}
  const past=()=>pastEnglish(ws,f,units,episodes,unitFor)
  assert.deepEqual(past().map(x=>x.id),['0','1'])
  assert.match(historyPrompt(past(),units,episodes),/an old expression/)
  const a={kind:'english',title:'One',id:'recall:0',ms:1000,written:'My new version.'}
  f.drafts[draftKey(a)]=a
  assert.ok(completePractice(f,a,'2027-01-03'))
  assert.equal(f.recent.english.id,'1')
  assert.equal(past()[0].answer,a.written)
  assert.equal(past()[0].phrase,'my note')
  assert.ok(validPractice(JSON.parse(JSON.stringify(f))))
})
