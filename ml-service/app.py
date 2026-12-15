import json
import math
import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from generate_dataset import FEATURES, ROOT

app = FastAPI(title='NightCommute ML')
rf = iso = None
try:
    rf = joblib.load(ROOT/'models'/'random_forest.joblib')
    iso = joblib.load(ROOT/'models'/'isolation_forest.joblib')
except FileNotFoundError:
    pass

class Movement(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra='forbid')
    deviation: float = Field(ge=0)
    deviationSeconds: float = Field(ge=0)
    speed: float = Field(ge=0)
    speedChange: float = Field(ge=0)
    headingChange: float = Field(ge=0,le=180)
    stopSeconds: float = Field(ge=0)
    progress: float
    accuracy: float = Field(ge=0)
    destinationDistance: float = Field(ge=0)

@app.get('/health')
def health():
    return {'available':rf is not None and iso is not None}

@app.get('/model-info')
def info():
    return {'models':['Random Forest','Isolation Forest'],'features':FEATURES,
            'source':'synthetic','anomalyScore':'Logistic transform of -10 times the Isolation Forest decision function'}

@app.get('/metrics')
def metrics():
    file=ROOT/'evaluation'/'metrics.json'
    if not file.exists():
        raise HTTPException(503,'Train the models first')
    return json.loads(file.read_text())

@app.post('/predict')
def predict(movement: Movement):
    if not health()['available']:
        raise HTTPException(503,'Models unavailable')
    frame=pd.DataFrame([movement.model_dump()],columns=FEATURES)
    probabilities=dict(zip(rf.classes_,rf.predict_proba(frame)[0].tolist()))
    label=max(probabilities,key=probabilities.get)
    decision=float(iso.decision_function(frame)[0])
    # Rank features by change in the winning score against each training reference median.
    references=[80,20,7,2,25,8,25,20,3500]
    perturbed=pd.concat([frame]*len(FEATURES),ignore_index=True)
    for index, feature in enumerate(FEATURES):
        perturbed.loc[index,feature]=references[index]
    adjusted=rf.predict_proba(perturbed)[:,list(rf.classes_).index(label)]
    contributions=sorted(({'feature':feature,'scoreDelta':float(probabilities[label]-score)}
                          for feature,score in zip(FEATURES,adjusted)),
                         key=lambda item:abs(item['scoreDelta']),reverse=True)[:3]
    return {'label':label,'score':probabilities[label],'probabilities':probabilities,
            'anomaly':decision<0,'anomalyScore':1/(1+math.exp(10*decision)),
            'contributions':contributions}
