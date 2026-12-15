# Model evaluation

Training uses seed 42. Run `npm.cmd run train` to regenerate the dataset, joblib files, JSON, and PNG plots. Artifacts are in [ml-service/evaluation](../ml-service/evaluation). The initial run achieved 76.39% Random Forest accuracy, 48.67% threshold baseline accuracy, and 75.36% Isolation Forest accuracy on synthetic held-out trips. See `metrics.json` for class precision, recall, macro F1, false-positive rates, confusion matrices and local single-call latency. Latency varies by host.

The baseline assigns suspicious to a window of at least 200 m deviation and 60 s duration, and classifies other deviations above 100 m as benign. It is a benchmark for a single synthetic window. The live rule engine additionally considers GPS accuracy, continuous evidence and user confirmation. Synthetic-data scores do not establish performance for real journeys or emergencies.
