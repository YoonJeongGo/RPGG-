from pathlib import Path
import json,re
P=Path(__file__).resolve().parent
read=lambda key:json.loads((P/(key+'.json')).read_text(encoding='utf8'))
cast=[None]+read('cast')+read('additional')
lines=(P/'자연계_개인편.txt').read_text(encoding='utf8').strip().splitlines()
records=[]
links=[
('라이벌','해나가 유리에서 본 역은 진짜예요. 누구나 보게 만들려는 게 위험한 겁니다.','색이 먼저냐, 소리가 먼저냐를 놓고 싸웠다. 실제로 동생을 발견한 건 가장 어린 관람객이었다.','소리를 듣는 사람을 기다린다.','내 귀로 정답을 대신 말하지 않는다.'),
('동료','그 사람이 안내판에 남긴 두 글자, 그걸 들고 가느라 내 양손이 다 바빴지.','맞지도 않는 소문으로 난방실에 손님이 몰려들자 간판을 지우고 두 사람은 첫 손님을 함께 돌려보냈다.','모르는 이름 앞에서는 시각만 남긴다.','동료가 증언하러 가는 날 직접 당직을 바꾼다.'),
('계약','돈을 못 받는 편지가 또 왔어요. 이 집 주인은 그래도 꼭 소매 끝을 다려 줘요.','아라는 옷에 뜬 주소를 바로 읽었고 해리는 주인의 동의를 받기 전에는 번역할 수 없다며 막아섰다.','급한 편지라도 스스로 열지 않는다.','봉투에 세탁 표시와 열람 허락을 따로 받는다.'),
('라이벌','남의 빨래를 내 연으로 찾고 갈 줄 알았지. 사흘 내내 먼저 올라와 도시락까지 쌌더라.','비바람이 잦아든 날 나래가 마지막 셔츠의 이름을 봤다. 이람은 대신 읽지 말라고 처음으로 정색했다.','실수를 농담으로 싸지 않는다.','먼저 사과하는 사람이 더 빠른 거라고 점수를 바꾼다.'),
('동료','거인이 무릎을 꿇으면 아이들보다 조금 크다는 걸 그날 처음 봤지.','인부들이 반장 편과 로크 편으로 갈렸다. 두 사람이 식탁을 사이에 두고 손도장으로 문 높이를 재며 공사를 재개했다.','누구에게 쓰일지 모르는 돌을 옮기지 않는다.','친구의 집 수리에 가장 작은 첫 돌을 가져온다.'),
('동경','저렇게 오래 키운 걸 남의 손에 쥐여 줄 수 있을까. 처음으로 씨앗을 선물하고 싶어졌어.','이한은 비오라가 새 땅을 싫어해 흙을 받지 않았다고 여겼다. 빈 주머니에서 같은 모양의 잎 여섯 장이 나왔다.','돌아오지 않는 선물을 견딘다.','씨앗을 사는 대신 옮겨 심은 곳의 노랫소리를 가져온다.'),
('라이벌','그 사람한테 빗소리를 빼앗기고 나서야 무대에 돌아온 발자국을 들었죠.','잘못된 박수를 빛으로 덮어 버린 일을 도윤이 지적한다. 객석을 완전히 비우고 둘은 첫날의 고요를 되살린다.','타인의 박수를 만들어 내지 않는다.','공연이 끝난 다음에는 조명실에 혼자 박수를 보낸다.'),
('사제','장사꾼이라고만 봤어요. 저는 안을 보는 법을 가르쳤는데 그분은 언제 녹여야 하는지 제게 가르쳤죠.','연구용 얼음을 녹인 대가로 설오가 아셀라에게 첫 남쪽 장날의 영수증을 보냈다. 뒷면에 얼음창의 수명이 적혀 있었다.','사라지는 과정을 한 편의 작품으로 남긴다.','연구 결과를 발표할 때 가족이 원하는 주소를 먼저 묻는다.')]
for j in range(8):
 meta,story,quest,growth,voices=[s.split('|') for s in lines[j*5:j*5+5]]
 assert list(map(len,(meta,story,quest,growth,voices)))==[20,8,5,12,19]
 n,m,title,nick,epithet,date,town,home,role,symbol,color,tone,habit,hobby,love,hate,fear,fault,precious,taboo=meta
 a,b=cast[int(n)],cast[int(m)]
 i,k=a['id'],b['id']
 me,peer='{{'+i+'}}','{{'+k+'}}'
 ch=[5,1,3,4,2,9,7,4][j]
 common=dict(region=a['region'],org=a['org'],status='신규 생성')
 def markup(s):return s.replace(b['name'],peer).replace(a['name'],me)
 def add(t,key,title_,body_,**x):records.append(dict(id=key,type=t,title=title_,body=markup(body_),**{**common,'characters':[i,k],**x}))
 first,secret,trial,after=story[3],story[4],story[5],story[7]
 goal,steps,choice,reward,shift=quest
 motto=growth[-1]
 traits=['화통한 낙관가. 칭찬보다 공정한 보수를 원한다.','시간을 잘 지키는 관찰자. 속으로는 옳게 돕는 법을 묻는다.','생활력이 강하다. 누군가를 대신 판단하길 두려워한다.','쉽게 웃고 달아난다. 사과할 때 끝까지 남고 싶다.','무뚝뚝하고 꼼꼼하다. 집에 돌아가면 남편이 웃을 장난을 궁리한다.','선뜻 나누지만 빈 화분을 보면 떠난 이를 그린다.','친절한 완벽주의자. 자기를 객석 쪽으로 초대해 줄 사람이 그립다.','깐깐한 장사꾼. 누군가 아무 대가 없이 찾아오길 바란다.'][j]
 details={'본명':me,'별명':nick,'칭호':epithet,'생일':date,'종족':'인간','고향':town,'거주지':home,'직책':role,'계열':a['cls'],'직업':a['job'],'외형':a['look'],'신체':f'{a["heightCm"]}cm · {a["weightKg"]}kg','문양':symbol,'대표색':color,'힘의 징표':a['gear'],'성격과 내면':traits,'가치관':motto,'말투':tone,'입버릇':habit,'취미':hobby,'좋아하는 것':love,'꺼리는 것':hate,'두려움':fear,'약점':fault,'가장 소중한 것':precious,'용서할 수 없는 일':taboo,'가족과 성장':story[0],'전환점':story[1],'능력과 복장':story[2],'현재 목표':goal,'위기에 보이는 모습':trial,'동행의 이유':markup(first),'힘의 한계':growth[2],'선택 이후':markup(story[6]),'후일담':after}
 add('profile','p-'+i,me+' · '+epithet,a['description'],characters=[i],age=a['age'],gender=a['gender'],birthYear=412-a['age'],public=a['description'],secret=secret,details=details)
 sceneNames=['고향의 풍경','처음 일어난 일','몸에 남은 표식','맞은편의 사람','감춘 사정','되돌릴 수 있는 밤','다음 날의 약속','그 후의 계절']
 add('personal','personal-'+i,title,'“'+habit+'”\n'+a['description'],chapter=ch,public=story[0],secret=secret,scenes=[{'title':str(u+1)+'장 · '+sceneNames[u],'body':markup(s),'spoiler':u>=4} for u,s in enumerate(story)])
 add('quest','quest-'+i,goal,markup(first),category='개인',chapter=ch,public=goal,details={'시작 조건':f'{ch}장 지역 개방 후 {home}에서 {peer}와 대화','목표':goal,'진행':markup(steps),'선택지와 결말':markup(choice),'선택 대사':voices[16],'관계 변화':markup(shift),'보상 제안':reward},secret=secret)
 add('voice','voice-'+i,nick+'의 말들',tone,characters=[i],public=voices[0],details=dict(zip('첫 등장/자기소개/동료 합류/기본 대기/이동/전투 시작/스킬 사용/필살기 사용/피격/위기/동료의 위기/승리/패배/전직/각성/회상/중요한 선택/최종 결전/엔딩'.split('/'),voices)))
 growths=[dict(title='기본 · '+a['job'],body=story[2])]
 for u in range(3):
    name,task,cost,line=growth[4*u:4*u+4]
    growths.append(dict(title=f'{u+1}차 · {name}',body=markup(task+'.'+'\n“'+line+'”\n'+cost+'. '+[symbol+' 문양을 소매에 수놓는다.',color+' 안감을 겉으로 돌려 입는다.','가슴의 '+symbol+' 표식을 떼어 동행에게 준다.'][u]),spoiler=u>0))
 add('promotion','promotion-'+i,'전직안 · '+growth[0]+'에서 '+growth[8]+'까지',story[1],scenes=growths,details={'동료의 영향':markup(shift),'계속 본업을 택할 경우':choice+' 이때는 위 승급 장면이 발생하지 않는다.','적용 범위':'선택형 성장 서사로만 기록한다.'})
 kind,bview,turn,one,two=links[j]
 add('relation','rel-'+n+'-'+m,title+' · 둘의 기억',first,kind=kind,past='기타',future='동료',chapter=ch,endChapter=min(10,ch+1),year=412,mutual=kind not in ('사제','동경'),aView=markup(story[6]),bView=bview,public=markup(first),secret=secret,details={'첫 만남':'회력 412년 · '+home,'호칭':me+' → '+peer+' 씨 / '+peer+' → '+nick,'처음의 기억':markup(first),'오해와 전환':markup(turn),'둘만의 대화':me+'　“'+habit+'”\n'+peer+'　“'+bview+'”','남겨진 영향':one+' '+two,'후일담':markup(shift)})
assert len(records)==48
(P/'lives6.json').write_text(json.dumps(records,ensure_ascii=False,indent=1),encoding='utf8')
