LINES = {
    603: "subtitle: All the future forms",
    604: "grammar: *will, going to*, present continuous, present simple (timetables) · future continuous · *may / might / could* · probability",
    605: "vocab: Technology · timetables and transport · expressions of probability",
    609: "- Choose the right future form for each situation.",
    610: "- Talk about timetables with the present simple.",
    611: "- Describe what you'll be doing at a moment in the future.",
    612: "- Talk about technology and make predictions with different degrees of certainty.",
    614: "@vocab Technology",
    628: "@vocab Timetables and travel",
    636: "@vocab Probability",
    643: "@grammar The future forms",
    644: "| Form | Use | Example |",
    646: "| **will** | prediction (opinion), instant decision, promise | *I think AI **will** change everything.* |",
    647: "| **going to** | decided plan, prediction with evidence | *We**'re going to** buy a house. Look out! You**'re going to** fall.* |",
    648: "| **present continuous** | arrangement with a date | *I**'m meeting** the client at 3.* |",
    649: "| **present simple** | timetables and schedules | *The train **leaves** at 7:15. The course **starts** on Monday.* |",
    650: "| **future continuous** (*will be + -ing*) | action in progress at a future moment | *This time tomorrow I**'ll be flying** to Madrid.* |",
    651: "| **may / might / could** | possibility | *It **might** rain. AI **could** replace some jobs.* |",
    653: "- The future continuous is also a polite way to ask about plans: ***Will** you **be using** the car tonight?*",
    655: "@grammar The probability scale",
    658: "- Position of *probably*: *I**'ll probably** go* · *I **probably won't** go.*",
    661: "@pron Contractions with WILL",
    662: "In speech, *will* is almost always contracted, even after nouns: *The train'll be late* ≈ \"the-train-l be late\". *It'll* ≈ \"it-l\". *I'll be* ≈ \"aisle be\".",
    721: "- Debate: *Will AI make our lives better or worse?* (Each of you defends one side; then swap.)",
    723: "- Your next month: plans (*going to*), arrangements (present continuous), timetables (present simple) and predictions (*will / might*).",
    724: "- Extra: a role-play at the bus station or the airport — buy a ticket and ask about times and platforms.",
    726: "@writing An article: How will we live in 2050? (130–150 words)",
    727: "Write an article for an online magazine. Talk about homes, work, transport and relationships in 2050. Use *will, might, is likely to, will be + -ing*.",
    732: "- **Timetables in the present simple:** *The movie starts at 8.*",
    733: "- **I'll be working** = I'll be in the middle of working (at that moment).",
    735: "- **eventually** = in the end, after a long time — not \"occasionally\" (a false friend of *eventualmente*).",
    736: "- **schedule** (US) / *timetable* (UK).",
    739: "yt | future forms will going to present continuous English | All the future forms in one video.",
    740: "yt | future continuous English grammar | *will be + -ing* with examples.",
    741: "yt | 6 Minute English artificial intelligence BBC | Artificial intelligence explained in simple English.",
    742: "movie | Back to the Future Part II (1989) | They travel to the year 2015: which predictions came true and which didn't? Great fun to compare.",
    743: "series | Black Mirror (S3, ep. 1 \"Nosedive\") | A future where everyone rates each other with stars on social media. Perfect for a debate. English subtitles.",
    746: "- Write the article *How will we live in 2050?*",
    747: "- Watch *Back to the Future Part II* and list 5 predictions that came true and 5 that didn't.",
    748: "- *Friends* + this week's *6 Minute English*.",
    749: "- Add errors to your *error log*.",
}
REAL = """
@dialogue "We'll be arriving quite late"
setting: Valeria calls a small hotel in Vancouver to book a room for a long weekend.
Receptionist: Good afternoon, Harbour View Hotel. How can I help?
Valeria: Hi! I'd like to book a double room for three nights, from Friday the 12th.
Receptionist: Let me check… Yes, we have a double room available. That's $180 a night, breakfast included.
Valeria: Perfect. Just one thing: our flight lands at 11:30 p.m., so we'll be arriving quite late. Is that a problem?
Receptionist: Not at all. Reception closes at midnight, but the night porter will be there. He'll give you your key.
Valeria: Great. And we're going to rent a car. Is there parking at the hotel?
Receptionist: Yes, it's $20 a day. Shall I reserve a space for you?
Valeria: Yes, please. I think we'll probably need it every day.
Receptionist: Done. Can I take your name and a card number to guarantee the booking?
Valeria: Sure. It's Valeria Ríos — that's R-I-O-S…
notice: **The flight lands at 11:30** (a timetable → present simple) · **we'll be arriving late** (in progress at a future time → future continuous) · **we're going to rent a car** (a plan) · **I think we'll probably need it** (a prediction).

@roleplay Booking by phone
situation: You're planning a weekend in San Diego with a friend. You call a small hotel to book a room.
you: The traveller. Your budget is $200 a night, and your bus gets in at midnight.
goal: Book a room with two beds for two nights.
goal: Explain your arrival time and make sure you'll be able to get in.
goal: Ask about parking or how to get to the beach, and confirm the total price.
moves: I'd like to book… · Our bus gets in at… · We'll be arriving… · Is breakfast included? · Could you confirm the total?
swap: You're the receptionist. Your teacher is the guest.
them: A friendly receptionist at a small, busy hotel.
twist: There are no rooms with two beds — only a double room, or a suite at $240 a night.
twist: Reception closes at 11 p.m.; late arrivals get a code for a key box. She must ask how it works.
check: Uses the right future forms (timetable, plan, future continuous).
check: Negotiates a solution within her budget — or politely says she'll look elsewhere.
check: Confirms dates, price and arrival instructions before hanging up.
"""
TAIL = """
@plan Session A (grammar & vocabulary · 120 min)
10 | Warm-up | *What are your plans for the weekend? What do you think will happen in Mexico this year?*
10 | Homework | Go over the GPS story.
25 | The future forms | The table, with examples from her real life. Ex. 1–2.
10 | Break |
25 | Future continuous + probability | *This time tomorrow I'll be…* The probability scale. Ex. 3–4.
25 | Technology | Ex. 5. Conversation: *How many hours a day do you spend on your phone? Are you addicted to anything?*
15 | Wrap-up | *Error on the board*. Homework.

@plan Session B (skills · 120 min)
10 | Warm-up | Quick predictions: *Will Mexico win the next World Cup? Will we live on Mars?*
25 | Reading | *Will your job exist in 2040?* + Ex. 6. What will happen to her own profession?
20 | Listening | *6 Minute English* on artificial intelligence: gist + 5 details.
10 | Break |
25 | Speaking | The AI debate (15 min) and her next month with every future form (10 min).
15 | Real life | Dialogue + role-play *Booking by phone* (back to back, like a real call), with your twists.
15 | Writing | Brainstorm the 2050 article; she finishes it at home.

@teacher
### Errors you will hear
- *I will meet the client at 3* (an arrangement) → *I'm meeting the client at 3*.
- *Tomorrow I go to the doctor* → *I'm going to the doctor tomorrow*.
- *Probably I will go* → *I'll probably go* (the first isn't wrong, but it sounds less natural).
- *Eventually I go to the gym* (meaning "sometimes") → *Occasionally I go to the gym*.

### The debate
Give her 3 minutes to prepare her arguments. Useful phrases for the debate: *In my opinion… · I see your point, but… · I'm not sure about that… · On the other hand…* Write them on a card for her to use.

### Online version
For the phone booking, turn the cameras off. For the extra station role-play, share a real bus or airport timetable on screen.
"""
