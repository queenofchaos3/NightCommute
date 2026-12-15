# Viva questions

**How does the system find a deviation?** It projects the fix onto the closest point of each route segment, then uses the shortest distance. Comparing to route waypoints alone overestimates distance between sparse points.

**Why allow for GPS accuracy?** A fix carries an uncertainty estimate. Weak fixes cannot provide reliable evidence of a significant deviation.

**Why measure duration?** A single off-route reading can come from noise or a short detour. The rule gathers continuous evidence and lets the traveller confirm safety.

**How do the models differ?** Random Forest learns labelled movement classes from decision trees. Isolation Forest learns what normal synthetic patterns look like and identifies easily isolated observations.

**How do you avoid data leakage?** Every window of a simulated trip belongs entirely to train or test.

**What happens if Python is offline?** The backend still evaluates the route and processes mandatory notifications and SOS.

**Why use JWT, bcrypt and hashed sharing tokens?** JWT carries authenticated identity, bcrypt slows password guessing after a data leak, and the database stores a digest of each share secret.

**How is simulation distinguished?** Its clock and input mode are explicit, and its channel notifications are recorded as simulated.

**How does this relate to SDG 11?** The project explores tools that can increase visibility during everyday urban journeys and help travellers contact people they trust.
