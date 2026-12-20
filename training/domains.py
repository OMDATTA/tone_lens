# %% 11. Retrieve the six notebook sources and check their schemas
# Run after training/train.py in the same session.
import zipfile
from collections import defaultdict
from sklearn.model_selection import GroupShuffleSplit
import gc
def source(slug, member, columns):
    name=slug.split('/')[-1]+'.zip'
    path=cache/name
    # For restricted networks users can put the unzipped CSV in cache/.
    if (cache/member).exists():
        return pd.read_csv(fetch(member,'local:'+member),usecols=columns)
    for host in ['www.kaggle.com/api','api.kaggle.com']:
        try:
            url=f'https://{host}/v1/datasets/download/{slug}'
            path=fetch(name,url)
            if zipfile.is_zipfile(path):
                with zipfile.ZipFile(path) as z, z.open(member) as f:
                    return pd.read_csv(f,usecols=columns)
            path.unlink()
        except OSError:
            continue
    raise RuntimeError(f'Place {member} in cache/ from https://www.kaggle.com/datasets/{slug} and rerun')
extra={}
def taskset(name,frame,names,limit=None,group=False):
    # Normalize once, cap the experiment before feature fitting and keep true labels.
    n=len(frame)
    frame=frame.dropna().copy()
    if limit and len(frame)>limit:
        frame=frame.sample(limit,random_state=SEED)
    frame['key']=frame.text.map(normalize)
    conflict=frame.groupby('key').y.transform('nunique')>1
    frame=frame[(frame.key!='') & ~conflict].drop_duplicates('key').reset_index(drop=True)
    frame['y']=frame.y.astype(int)
    assert set(frame.y)==set(range(len(names)))
    if group:
        a,b=next(GroupShuffleSplit(n_splits=1,test_size=.2,random_state=SEED).split(frame,groups=frame.group))
        tr,te=frame.iloc[a],frame.iloc[b]
        assert not set(tr.group)&set(te.group)
    else:
        tr,te=train_test_split(frame,stratify=frame.y,test_size=.2,random_state=SEED)
    assert not set(tr.key)&set(te.key)
    print(name,n,'source rows;',len(tr),'train;',len(te),'test')
    extra[name]=dict(raw=n,sizes=[len(tr),len(te)],names=names,limit=limit)
    return tr,te
def fit_specialist(name,frame,names,limit=None,group=False):
    tr,te=taskset(name,frame,names,limit,group)
    vector=TfidfVectorizer(analyzer=str.split,min_df=2,max_features=20000,sublinear_tf=True)
    X=vector.fit_transform(tr.key)
    clf=LogisticRegression(C=5,class_weight='balanced',max_iter=300)
    with threadpool_limits(limits=1):
        clf.fit(X,tr.y)
    pred=clf.predict(vector.transform(te.key))
    stats=classification_report(te.y,pred,target_names=names,output_dict=True,zero_division=0)
    extra[name].update(test=stats,confusion=confusion_matrix(te.y,pred).tolist(),
        parity=dict(zip(probes,clf.predict_proba(vector.transform([normalize(x) for x in probes])).tolist())))
    print('Macro F1',round(stats['macro avg']['f1-score'],4))
    mat=np.column_stack((vector.idf_,clf.coef_.T)).round(7)
    bundle[name]=dict(names=names,bias=clf.intercept_.tolist(),enriched=False,
        table=dict(zip(vector.get_feature_names_out().tolist(),mat.tolist())))
    if name in ('food','film'):
        v,m,*_=winners['sentiment']
        extra[name]['social_baseline_f1']=float(f1_score(te.y,m.predict(v.transform(te.text)),average='macro'))
    return tr,te,vector,clf
# %% 12. Six emotions, a separate 13-label tweet model and overlap audit
feelings=['Sadness','Joy','Love','Anger','Fear','Surprise']
emotion=source('nelgiriyewithana/emotions','text.csv',['text','label']).rename(columns={'label':'y'})
other=source('abdallahwagih/emotion-dataset','Emotion_classify_Data.csv',['Comment','Emotion'])
other=other.rename(columns={'Comment':'text'})
other['key']=other.text.map(normalize)
other['y']=other.Emotion.str.title().map(dict(zip(feelings,range(6))))
# Hold out the entire three-class collection before sampling the larger source.
exclude=set(other.key)
overlap=emotion.text.map(normalize).isin(exclude)
et,ev,encoder,emo=fit_specialist('emotion',emotion.loc[~overlap],feelings,100000)
extra['emotion'].update(raw=len(emotion),excluded_overlap=int(overlap.sum()))
other_raw=len(other)
other=other.drop_duplicates('key').dropna()
p=emo.predict(encoder.transform(other.key))
extra['transfer']=dict(rows=len(other),accuracy=float((p==other.y).mean()),raw=other_raw,
    labels=['Joy','Anger','Fear'],recall={feelings[i]:float((p[other.y==i]==i).mean()) for i in [1,3,4]})
print('Transfer audit',extra['transfer'])
del emotion,et,ev,encoder,emo,other
tweets=source('pashupatigupta/emotion-detection-from-text','tweet_emotions.csv',['content','sentiment'])
names13=sorted(tweets.sentiment.str.title().unique().tolist())
tweets['y']=tweets.sentiment.str.title().map(dict(zip(names13,range(len(names13)))))
fit_specialist('mood',tweets.rename(columns={'content':'text'})[['text','y']],names13)
del tweets
gc.collect()
# %% 13. Food ratings and movie reviews as separate sentiment domains
food=source('snap/amazon-fine-food-reviews','Reviews.csv',['Text','Score','ProductId'])
food['y']=np.sign(food.Score-3)+1
food=food.rename(columns={'Text':'text','ProductId':'group'})
fit_specialist('food',food[['text','group','y']],labels['sentiment'],80000,True)
del food
gc.collect()
movie=fetch('movieReviews.txt','https://w3.cs.jmu.edu/spragunr/CS139/activities/sentiment_pa5/movieReviews.txt')
lines=movie.read_text(encoding='latin1').splitlines()
film=pd.DataFrame({'score':[int(s[0]) for s in lines],'text':[s[2:].strip() for s in lines]})
for token,target in [('cat',19/6),('dog',31/19),('is',2.0254833040421794)]:
    assert np.isclose(film[film.text.map(lambda s: token in s.lower().split())].score.mean(),target)
film['y']=np.sign(film.score-2)+1
ft,fv,_,_=fit_specialist('film',film,labels['sentiment'])
lex=defaultdict(list)
for row in ft.itertuples():
    for word in set(row.key.split()):
        lex[word].append(row.score)
lexicon={w:round(float(np.mean(scores)),4) for w,scores in lex.items() if len(scores)>=3}
def word_rating(words):
    scores=[lexicon[w] for w in words.split() if w in lexicon]
    return np.mean(scores) if scores else 2.0
extra['film']['lexicon_mae']=float(np.abs(fv.key.map(word_rating)-fv.score).mean())
# %% 14. Analyze UK discussion over time without treating predictions as truth
uk=source('tejasurya/latest-elected-uk-prime-minister-rishi-sunak','uk_pm.csv',['text','created_at','language'])
raw_uk=len(uk)
uk=uk[uk.language=='en'].dropna().copy()
uk['hour']=pd.to_datetime(uk.created_at,utc=True,errors='coerce').dt.floor('h')
uk=uk.sort_values('hour').dropna(subset=['hour'])
uk['key']=uk.text.map(normalize)
uk=uk[uk.key!=''].drop_duplicates('key')
v,m,*_=winners['sentiment']
uk['pred']=m.predict(v.transform(uk.text))
hourly=pd.crosstab(uk.hour,uk.pred).reindex(columns=[0,1,2],fill_value=0)
extra['uk']=dict(raw=raw_uk,rows=len(uk),counts=hourly.sum().tolist(),
    hours=[[d.strftime('%Y-%m-%d %H:%M'),*map(int,r)] for d,r in hourly.iterrows()])
print('UK English unique posts:',len(uk),'hours:',len(hourly))
hourly.columns=labels['sentiment']
hourly.plot.area(figsize=(10,3),color=['#eb8569','#b9c0bf','#3a806a'],title='Predicted labels per observed hour (UTC)')
plt.tight_layout()
plt.show()
del uk
# %% 15. Compare specialist performance and publish a portable bundle
fig,ax=plt.subplots(figsize=(8,3))
pd.DataFrame({k:{'Social model':extra[k]['social_baseline_f1'],'Specialist':extra[k]['test']['macro avg']['f1-score']} for k in ['food','film']}).T.plot.bar(ax=ax,color=['#a6bcb7','#153b38'],rot=0)
ax.set_ylabel('Test macro F1')
plt.tight_layout()
plt.show()
save('models.json',bundle)
save('domains.json',dict(extra,lexicon=lexicon))
save('report.json',dict(report,sources=sources,sklearn=sklearn.__version__,paired_audit=audit))
print('Exported',list(bundle))
