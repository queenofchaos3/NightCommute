# Limitations and future scope

Foreground GPS depends on browser permissions, signal quality, networking and the device keeping the page active. A locked phone or suspended browser can interrupt updates. The system waits for location evidence after a gap. It does not automatically contact emergency services. Poor GPS readings can delay warnings.

The route thresholds are configurable prototype settings. Synthetic training and simulated results have no real-world emergency calibration. A planned route persists until private records are removed. Latest locations shown in active trips can become stale when tracking is paused.

Public maps can be rate-limited or temporarily unavailable. SMTP delivery needs configuration and verification. SMS remains simulated. Potential future work includes validated GPS studies under ethics approval, native foreground-service support, durable outbox processing, automated retention of planned routes, stronger multi-instance concurrency controls, and real notification providers.
