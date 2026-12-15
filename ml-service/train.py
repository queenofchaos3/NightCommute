import json
from time import perf_counter
import joblib
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import seaborn as sns
from sklearn.ensemble import RandomForestClassifier, IsolationForest
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, confusion_matrix
from generate_dataset import FEATURES, ROOT, generate

def evaluate(y, predictions, labels, positive):
    report = classification_report(y,predictions,labels=labels,output_dict=True,zero_division=0)
    matrix = confusion_matrix(y,predictions,labels=labels)
    negative = np.asarray(y) != positive
    fpr = float(np.mean(np.asarray(predictions)[negative] == positive))
    return dict(accuracy=report['accuracy'],precision=report['macro avg']['precision'],
                recall=report['macro avg']['recall'],f1=report['macro avg']['f1-score'],
                falsePositiveRate=fpr,labels=labels,matrix=matrix.tolist(),report=report)

def main():
    data = generate()
    trips = data.drop_duplicates('tripId')
    train_ids, test_ids = train_test_split(trips.tripId,test_size=.25,random_state=42,stratify=trips.scenario)
    assert not set(train_ids) & set(test_ids)
    train, test = (data[data.tripId.isin(ids)] for ids in (train_ids,test_ids))
    rf = RandomForestClassifier(n_estimators=120,min_samples_leaf=5,random_state=42,n_jobs=1)
    rf.fit(train[FEATURES],train.label)
    normal = train[train.label == 'normal'][FEATURES]
    iso = IsolationForest(n_estimators=100,contamination=.07,random_state=42).fit(normal)
    X = test[FEATURES]
    y = test.label
    start = perf_counter()
    rf.predict_proba(X.iloc[:1])
    rf_ms = (perf_counter()-start)*1000
    start = perf_counter()
    iso.decision_function(X.iloc[:1])
    iso_ms = (perf_counter()-start)*1000
    labels = list(rf.classes_)
    baseline = np.where((test.deviation>=200)&(test.deviationSeconds>=60),'suspicious',
                        np.where(test.deviation>=100,'benign','normal'))
    metrics = {
        'randomForest':evaluate(y,rf.predict(X),labels,'suspicious'),
        'baseline':evaluate(y,baseline,labels,'suspicious'),
        'isolationForest':evaluate(np.where(y=='normal','normal','anomaly'),
                                    np.where(iso.predict(X)==-1,'anomaly','normal'),
                                    ['normal','anomaly'],'anomaly'),
        'featureImportance':dict(zip(FEATURES,rf.feature_importances_.tolist())),
        'latencyMs':{'randomForest':rf_ms,'isolationForest':iso_ms},
        'dataset':{'records':len(data),'trips':len(trips),'trainTrips':len(train_ids),
                   'testTrips':len(test_ids),'source':'synthetic','scenarios':data.scenario.value_counts().to_dict()}
    }
    for directory in ('models','evaluation'):
        (ROOT/directory).mkdir(exist_ok=True)
    joblib.dump(rf,ROOT/'models'/'random_forest.joblib',compress=3)
    joblib.dump(iso,ROOT/'models'/'isolation_forest.joblib',compress=3)
    (ROOT/'evaluation'/'metrics.json').write_text(json.dumps(metrics,indent=2))
    for name in ('randomForest','baseline','isolationForest'):
        result=metrics[name]
        fig,ax=plt.subplots(figsize=(6,4))
        sns.heatmap(result['matrix'],annot=True,fmt='d',cmap='Blues',ax=ax,
                    xticklabels=result['labels'],yticklabels=result['labels'])
        ax.set(xlabel='Predicted',ylabel='Synthetic label',title=name)
        fig.tight_layout()
        fig.savefig(ROOT/'evaluation'/f'{name}.png',dpi=150)
        plt.close(fig)
    fig,ax=plt.subplots(figsize=(7,4))
    pd.Series(metrics['featureImportance']).sort_values().plot.barh(ax=ax)
    ax.set(xlabel='Mean decrease in impurity',title='Random Forest feature importance')
    fig.tight_layout()
    fig.savefig(ROOT/'evaluation'/'feature_importance.png',dpi=150)
    plt.close(fig)
    print({name:round(metrics[name]['accuracy'],4) for name in ('randomForest','baseline','isolationForest')})

if __name__ == '__main__':
    main()
