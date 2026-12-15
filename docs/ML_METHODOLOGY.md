# ML methodology

```mermaid
flowchart LR
  Data[330 synthetic trips] --> Split[Stratified split grouped by trip ID]
  Split --> Train[Training trips]
  Split --> Test[Held-out trips]
  Train --> RF[Random Forest]
  Train --> Normal[Normal training windows]
  Normal --> IF[Isolation Forest]
  RF --> Eval[Scores and confusion matrices]
  IF --> Eval
  Test --> Eval
  Test --> Baseline[Route-distance threshold baseline]
  Baseline --> Eval
```

The generator writes 20 windows per simulated trip with shared trip-level variation and random window noise. The scenario defines the class, while movement distributions overlap. A stratified split groups all windows of a trip together. Random Forest uses distance, duration, speed, speed change, heading change, stop duration, progress, accuracy and distance to destination. The reported local contributors show the change in winning class score after replacing one feature with a fixed reference value. Correlation and feature interactions limit interpretation.

Isolation Forest fits normal-labelled training windows. A raw scikit-learn decision function below zero flags an anomaly. The displayed score is logistic of minus ten times the decision function, with the boundary at 0.5. The evaluation treats benign and suspicious scenario windows as the held-out non-normal group. The classifier and anomaly outputs describe synthetic scenarios. Model predictions can add an advisory but cannot block escalation or SOS.
