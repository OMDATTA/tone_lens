# %% 1. Dependencies and reproducibility
from pathlib import Path
import json, re, hashlib, time
from urllib.request import urlopen
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import sklearn
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (f1_score, fbeta_score, classification_report, confusion_matrix,
                             average_precision_score, ConfusionMatrixDisplay)
from sklearn.model_selection import train_test_split
from threadpoolctl import threadpool_limits

SEED = 42
cache = Path('cache')
out = Path('public')
cache.mkdir(exist_ok=True)
out.mkdir(exist_ok=True)
sources = {}
def fetch(name, url):
    path = cache/name
    if not path.exists():
        for attempt in range(3):
            try:
                with urlopen(url, timeout=180) as response:
                    data = response.read()
                path.write_bytes(data)
                break
            except OSError:
                if attempt == 2:
                    raise
                time.sleep(2)
    sources[name] = dict(url=url, sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    return path

# %% 2. Load English TweetEval sentiment and iSarcasmEval Task A
root = 'https://raw.githubusercontent.com/'
def sentiment(part):
    def lines(kind):
        name = part+'_'+kind+'.txt'
        return fetch('sentiment_'+name,root+'cardiffnlp/tweeteval/main/datasets/sentiment/'+name).read_text(encoding='utf8').rstrip('\n').split('\n')
    return pd.DataFrame({'text':lines('text'),'y':list(map(int,lines('labels')))})
def sarcasm(name,folder):
    df = pd.read_csv(fetch(name,root+'iabufarha/iSarcasmEval/main/'+folder+'/'+name))
    return df.rename(columns={'tweet':'text','sarcastic':'y'})[['text','y']].dropna()
labels = {'sentiment':['Negative','Neutral','Positive'], 'sarcasm':['Unmarked','Sarcastic']}
raw = {'sentiment':[sentiment(p) for p in ['train','val','test']],
       'sarcasm':[sarcasm('train.En.csv','train'),sarcasm('task_A_En_test.csv','test')]}
# %% 3. Normalize and audit duplicates before fitting
def normalize(s):
    s = s.lower().replace('’',"'")
    s = re.sub(r"https?://[^ \t\r\n]+|@[a-z0-9_]+|#(?:sarcasm|sarcastic|irony)(?![a-z0-9_])"," ",s)
    return ' '.join(re.findall(r"[a-z]+(?:'[a-z]+)?|[0-9]+|[!?]+|[🙄😂😭😍😒💀😊😡😢👍❤🤣]",s))
def prepare(parts):
    seen,clean = set(),[]
    for df in parts:
        d = df.assign(key=df.text.map(normalize)).drop_duplicates('key')
        d = d[(d.key!='') & ~d.key.isin(seen)].copy()
        seen.update(d.key)
        d['y'] = d.y.astype(int)
        clean.append(d.reset_index(drop=True))
    if len(clean)==2:
        tr,va = train_test_split(clean[0],test_size=.2,stratify=clean[0].y,random_state=SEED)
        clean = [tr,va,clean[1]]
    assert len(set.union(*(set(d.key) for d in clean)))==sum(map(len,clean))
    return clean
data = {k:prepare(v) for k,v in raw.items()}
fig,axes = plt.subplots(1,2,figsize=(10,3))
for ax,(k,parts) in zip(axes,data.items()):
    print(k,'raw',sum(map(len,raw[k])),'clean train/validation/test',list(map(len,parts)))
    counts = pd.DataFrame([d.y.value_counts().sort_index() for d in parts],index=['train','validation','test'])
    counts.columns = labels[k]
    print(counts, 'Median train tokens:',parts[0].key.str.split().str.len().median())
    counts.div(counts.sum(axis=1),axis=0).plot.barh(stacked=True,ax=ax,title=k,color=['#31565c','#f39062','#a2d2b4'])
plt.tight_layout()
plt.show()
# %% 4. Token, phrase and subword features shared with the browser
def features(s):
    words = normalize(s).split()
    yield from words
    for a,b in zip(words,words[1:]):
        yield a+' '+b
    for w in words:
        if len(w)>=4:
            for i in range(len(w)):
                yield '~'+('^'+w+'$')[i:i+3]
def baseline(s):
    return normalize(s).split()
def train(task, analyzer):
    tr,va,_ = data[task]
    vec = TfidfVectorizer(analyzer=analyzer, sublinear_tf=True, min_df=2,max_features=45000)
    X = vec.fit_transform(tr.text)
    model = LogisticRegression(C=4,max_iter=400,class_weight='balanced' if task=='sarcasm' else None)
    with threadpool_limits(limits=1):
        model.fit(X,tr.y)
    scores = model.predict_proba(vec.transform(va.text))
    t = None
    if task=='sarcasm':
        grid = np.arange(20,81)/100
        t = float(max(grid,key=lambda x:fbeta_score(va.y,scores[:,1]>=x,beta=0.5)))
        score = fbeta_score(va.y,scores[:,1]>=t,beta=0.5)
    else:
        score = f1_score(va.y,scores.argmax(1),average='macro')
    return vec,model,t,float(score)
# %% 5. Compare validation results and freeze each winner
winners,report = {},{}
for task in data:
    trials = {a.__name__:train(task,a) for a in (baseline,features)}
    winner = max(trials,key=lambda a:trials[a][-1])
    winners[task] = trials[winner]
    report[task] = dict(selected=winner,validation={k:v[-1] for k,v in trials.items()},
                        sizes=list(map(len,data[task])))
    print(task,report[task],'threshold',winners[task][2])
# %% 6. Held-out evaluation and error analysis
fig,axes = plt.subplots(1,2,figsize=(10,4))
for ax,(task,(vec,model,t,_)) in zip(axes,winners.items()):
    test = data[task][-1]
    prob = model.predict_proba(vec.transform(test.text))
    pred = (prob[:,1]>=t).astype(int) if t else prob.argmax(1)
    cm = confusion_matrix(test.y,pred)
    result = classification_report(test.y,pred,target_names=labels[task],output_dict=True,zero_division=0)
    report[task].update(test=result,confusion=cm.tolist(),threshold=t)
    if t:
        report[task]['average_precision']=float(average_precision_score(test.y,prob[:,1]))
    print(task,pd.DataFrame(result).T.round(3))
    ConfusionMatrixDisplay(cm,display_labels=labels[task]).plot(ax=ax,cmap='BuGn',colorbar=False)
    ax.set_title(task)
    errors = test.assign(prediction=pred,score=prob.max(axis=1))
    print(errors[errors.y!=pred].nlargest(3,'score')[['key','y','prediction']].to_string(index=False,max_colwidth=75))
plt.tight_layout()
plt.show()
# %% 7. Export learned weights and parity fixtures without pickle or a Python server
probes = ["I love waiting for the bus in the rain!", "It was fine.", "Can't believe this 🙄", "a", "I’m so happy 😊", "I hate it!", "hello @USER https://example.org", "great great great"]
bundle = {}
for task,(vec,model,t,_) in winners.items():
    weights = np.column_stack((vec.idf_,model.coef_.T)).round(7)
    bundle[task] = dict(names=labels[task],threshold=t,bias=model.intercept_.tolist(),
                        enriched=report[task]['selected']=='features',
                        table=dict(zip(vec.get_feature_names_out().tolist(),weights.tolist())))
    report[task]['vocabulary']=len(weights)
    report[task]['parity']=dict(zip(probes,model.predict_proba(vec.transform(probes)).tolist()))
def save(name,obj):
    (out/name).write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf8')
save('models.json',bundle)
save('report.json',dict(report,sources=sources,sklearn=sklearn.__version__))
print('Ready:',(out/'models.json').stat().st_size,'bytes')
# %% 8. Paired robustness audit on unseen validation texts
# Only evaluate a pair if both versions are absent from training.
pairs = pd.read_csv(cache/'train.En.csv').dropna(subset=['tweet','rephrase'])
tr,va,te = data['sarcasm']
pairs = pairs[pairs.tweet.map(normalize).isin(va.key) &
              ~pairs.rephrase.map(normalize).isin(tr.key)].drop_duplicates('tweet')
vec,model,t,_ = winners['sarcasm']
def sarcasm_score(texts):
    return model.predict_proba(vec.transform(texts))[:,1]
a,b = sarcasm_score(pairs.tweet),sarcasm_score(pairs.rephrase)
delta = a-b
rng = np.random.default_rng(SEED)
means = rng.choice(delta,size=(2000,len(delta))).mean(axis=1)
audit = {'pairs':len(pairs),'rank_correct':float((delta>0).mean()),
         'both_correct':float(((a>=t)&(b<t)).mean()),'mean_score_gap':float(delta.mean()),
         'bootstrap_95_interval':np.quantile(means,[.025,.975]).tolist()}
print(audit)
plt.figure(figsize=(8,3))
plt.hist(delta,bins=24,color='#307c74')
plt.axvline(0,color='#e55034')
plt.xlabel('Sarcastic original score minus literal rephrase score')
plt.ylabel('Validation pairs')
plt.tight_layout()
plt.show()
save('report.json',dict(report,sources=sources,sklearn=sklearn.__version__,paired_audit=audit))
