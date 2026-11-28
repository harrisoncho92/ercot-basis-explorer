import json,sys
d=sys.argv[1]
S=[
(0,3,"같은 100MW 태양광,\n노드만 달라도 연 약 $1.45M 차이","Same 100 MW solar plant.\nTwo nodes. ~$1.45M a year apart."),
(3,7,"저는 컨설팅 보고서 숫자를\n옮겨 적던 개발자였습니다","I used to copy numbers\nfrom consultant reports."),
(7,11,"MIT DMD에서 LP와\n쉐도우 프라이스를 배웠고","Then MIT DMD taught me\nLP and shadow prices."),
(11,16,"그래서 AI 연구소를 만들었습니다\n소장 + 에이전트 8명","So I built an AI lab:\na director and 8 agents."),
(16,20,"진짜 ERCOT 데이터\n12개월, 15분 단위","Real ERCOT data:\n12 months, 15-minute prices."),
(20,26,"서부 텍사스 두 노드\nBUZI -$998K / GRYH +$453K","Two West Texas nodes:\nBUZI -$998K / GRYH +$453K"),
(26,29,"차이: $1,451,109 / 년","The gap: $1,451,109 a year"),
(29,34,"태양광 노드 95개를\n지도에 올렸습니다","I put 95 solar nodes\non a map."),
(34,39,"검수 AI는 자기가 검수하는\n코드를 읽을 수 없습니다","My QA auditor can't read\nthe code it audits."),
(39,44,"다음엔 어떤 POI / 허브를\n비교할까요?","Which POI or hub\nshould I compare next?"),
]
def ts(x):
    ms=int(round(x*1000));return "%02d:%02d:%02d,%03d"%(ms//3600000,ms//60000%60,ms//1000%60,ms%1000)
for i,l in ((2,"ko"),(3,"en")):
    out=[]
    for n,s in enumerate(S,1):
        out.append("%d\n%s --> %s\n%s\n"%(n,ts(s[0]),ts(s[1]-0.05),s[i]))
    open(d+"/subtitles_%s.srt"%l,"w",encoding="utf-8").write("\n".join(out))
open(d+"/cues.json","w",encoding="utf-8").write(json.dumps(S,ensure_ascii=False))

