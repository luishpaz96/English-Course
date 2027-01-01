_L = {
    41: "subtitle: Question tags, indirect questions and personality",
    42: "grammar: *Question tags* · indirect questions (*Could you tell me…?*) · social conversation",
    43: "vocab: Personality idioms · conversation expressions",
    47: "- Use *question tags* to check information or invite someone to talk.",
    48: "- Ask indirect questions, which are more polite and natural.",
    49: "- Describe personality with idioms and natural expressions.",
    50: "- Keep a social conversation flowing, with smooth transitions.",
    52: "@vocab Personality idioms",
    67: "@vocab Conversation fillers",
    78: "An auxiliary + a pronoun at the end of the sentence. **Positive sentence → negative tag; negative sentence → positive tag.**",
    80: "| Sentence | Tag |",
    89: "**Special cases:** *I'm late, **aren't I?*** · *Let's go, **shall we?*** · *Close the door, **will you?*** · *Everybody's here, **aren't they?*** · *Nothing happened, **did it?*** (*nothing, never, nobody* are already negative).",
    91: "**Intonation:** voice going **down** ↘ = you're sure and expect agreement · voice going **up** ↗ = it's a real question.",
    93: "@grammar Indirect questions",
    94: "More polite. After the introduction, use **normal word order (subject + verb) and no *do / does / did***.",
    96: "| Direct | Indirect |",
    103: "Useful introductions: *Could you tell me… · Do you know… · I was wondering… · Would you mind telling me… · Do you have any idea…*",
    105: "@pron Tag intonation",
    106: "Practise the same sentence with two melodies: *You're coming tonight, aren't you?↘* (I'm sure) · *You're coming tonight, aren't you?↗* (I'm not sure). The difference completely changes the message.",
    177: "- Party simulation: your teacher is a guest you don't know. Keep a 5-minute conversation going with *question tags*, indirect questions and transitions (*By the way… Speaking of…*).",
    178: "- Role-play at a hotel reception or a customer service desk: ask 6 polite, indirect questions.",
    181: "@writing The most interesting person I know (200–230 words)",
    182: "A magazine is running a writing competition: *\"The most interesting person I know\"*. Describe that person: what they're like, what makes them special and an anecdote that shows it. Use idioms from the unit.",
    187: "- **I'm…, aren't I?** (never *amn't I*).",
    188: "- **Indirect questions use normal word order:** *Could you tell me where the station is?* ✓",
    189: "- **Intonation changes the meaning** of a tag: ↘ you're confirming, ↗ you're asking.",
    190: "- **laid-back** = relaxed, calm (very common for people and places).",
    191: "- **Fair enough** = OK, that's reasonable (very natural in speech).",
    194: "yt | question tags intonation English | How and when to use *question tags* (with the right intonation).",
    195: "yt | indirect questions polite English | Indirect questions to sound more polite.",
    196: "yt | Susan Cain the power of introverts TED | A famous TED talk about the value of introverts.",
    197: "series | The Office (US) (S2) | Extreme personalities in an office, with the most awkward boss on TV. English subtitles.",
    198: "movie | The Holiday (2006) | Two women swap homes between Los Angeles and a little English village: opposite personalities and lots of social conversation.",
    201: "- Write *The most interesting person I know*.",
    202: "- Watch Susan Cain's TED talk and write a 5-sentence summary.",
    203: "- Start your B2 *vocabulary notebook* (collocations + an example of your own).",
    204: "- Choose the current-affairs topic you'll present in Session B of the next unit.",
}
LINES = {k + 3: v for k, v in _L.items()}
VOCAB = [
    "someone who loves being with other people",
    "someone who stays up late / someone who gets up early",
    "someone who spends hours sitting and watching TV",
    "someone who thinks they know everything",
    "be very kind and generous",
    "think you're very important",
    "be the most fun person at a social event",
    "be private; not share much with others",
    "annoy someone",
    "start talking about your feelings",
    "nice to your face but unkind behind your back",
    "calm and sensible",
    "relaxed and easy-going",
    "to introduce a new topic",
    "to connect with something just mentioned",
    "to go back to the main point, or to end a topic",
    "to mention something you've just remembered",
    "to ask for clarification",
    "to show you understand",
    "to check that the other person understands",
    "that's reasonable; I accept that",
]
REAL = """
@dialogue "I was wondering if you could help me"
setting: Valeria walks into a co-working space in Austin, Texas, to ask about membership.
Host: Hi there! Welcome to The Hive. You're not a member yet, are you?
Valeria: No, not yet — I was wondering if you could tell me a bit about the memberships.
Host: Of course. We have a hot-desk plan and a dedicated-desk plan. Do you know how often you'd come in?
Valeria: Probably three or four days a week. Could you tell me what the difference is between the two?
Host: Sure. With hot-desking, you sit wherever there's space. With a dedicated desk, it's always yours, and you can leave your things overnight.
Valeria: I see. And do you know whether the meeting rooms are included?
Host: Four hours a month are included; after that, it's $15 an hour.
Valeria: Fair enough. Would you mind telling me what the cancellation policy is?
Host: It's month to month — you just give us thirty days' notice.
Valeria: Perfect. It's pretty quiet in here, isn't it?
Host: It is! Mornings are busier, though. Would you like a free day pass to try it out?
Valeria: That would be great, thanks.
notice: Indirect questions keep normal word order: **Could you tell me what the difference is?** (not *what is the difference*) · **Do you know whether the meeting rooms are included?** Question tags invite agreement: **You're not a member yet, are you? · It's pretty quiet, isn't it?**

@roleplay Finding out politely
situation: You've just moved to Boston and you want to join a language-exchange club that meets at the public library. You go to the front desk.
you: A newcomer who wants clear information — and asks for it politely.
goal: Find out when and where the club meets, how much it costs and how to sign up.
goal: Ask every question indirectly.
goal: Keep the small talk going with at least two question tags.
moves: Could you tell me…? · Do you know if…? · I was wondering whether… · Would you mind telling me…? · …, isn't it? / …, don't they?
swap: You're the librarian, who is a bit distracted. Your teacher asks the questions.
them: A friendly but very busy librarian who keeps getting interrupted by the phone.
twist: Answer the phone in the middle of her question; when you come back, say "Sorry, what were you saying?" She should rephrase the question politely.
twist: The club is full this month and there's a waiting list. She should ask about alternatives (another club, an online group, next month).
check: Uses indirect questions with the correct word order.
check: Uses question tags with the right auxiliary and intonation.
check: Handles the interruptions and the waiting list politely.
"""
TAIL = """
@plan Session A (grammar & vocabulary · 120 min)
10 | Warm-up | Free conversation: *What's been happening in your life?* Note down fossilised errors.
10 | Welcome to B2 | Results of the B1 final test, the goals of B2, the *vocabulary notebook* and the list of fossilised errors. From now on, even the vocabulary is in English.
25 | Question tags | The table and the special cases. Practise the ↘ / ↗ intonation. Ex. 1 and 4.
10 | Break |
25 | Indirect questions | Ex. 2. Game: you're a grumpy receptionist; she can only ask indirect, polite questions.
25 | Idioms + conversation | Ex. 3 and 5. Describe 5 people you know with the idioms.
15 | Wrap-up | *Error on the board*, focusing on fossilised errors. Homework.

@plan Session B (skills · 120 min)
10 | Warm-up | *Introvert or extrovert?* A short oral quiz.
25 | Reading | *Introvert, extrovert… or somewhere in between?* + Ex. 6.
20 | Listening | An 8–10-minute extract from Susan Cain's TED talk: main idea + 3 arguments.
10 | Break |
25 | Speaking | The party simulation (15 min) + discussion (10 min).
15 | Real life | Dialogue + role-play *Finding out politely* with your twists.
15 | Writing | Plan the competition text: choose the person, the anecdote and the idioms.

@teacher
### Fossilised errors: the B2 plan
Choose the 3 errors she repeats most and write them on a card that's visible in every class. Every time she gets one right, celebrate; every time she gets it wrong, just point to the card. When an error has disappeared for 3 classes in a row, replace it with another one.

### Errors you will hear
- *You're coming, isn't it?* → *aren't you?* (the all-purpose *isn't it?* comes from Spanish *¿verdad?*).
- *Could you tell me where is the bathroom?* → *where the bathroom is?*
- *Do you know what time does it open?* → *what time it opens?*

### Online version
The party simulation works well on camera: put on a hat or change your background to "be someone else". 😄
"""
