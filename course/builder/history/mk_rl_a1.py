"""Genera los parches Real life de A1 (p1/a1_1_k.py, a1_2_k.py)."""
import pathlib
P = pathlib.Path('/home/claude/p1')
U = {}

U[('a1_1', 1)] = (229, "20 | Real life + cierre | Diálogo *Checking in* y role-play en el hotel: ella deletrea su nombre real; luego cambian papeles. Lectura + Ej. 6–7. Tarea. *Exit ticket*: 3 saludos y su nombre deletreado.", """
@dialogue "Checking in"
setting: Valeria llega a un hotel en San Antonio, Texas. La recepcionista le pide su nombre… ¡y que lo deletree!
Receptionist: Good evening! Welcome to the River Hotel.
Valeria: Hi! I have a reservation. My name is Valeria López.
Receptionist: Can you spell your last name, please?
Valeria: Sure. L-O-P-E-Z.
Receptionist: Thank you. You're in room 214. Here's your key.
Valeria: Thank you very much!
Receptionist: You're welcome. Have a nice evening!
notice: **Can you spell…?** (¿puede deletrear…?) · **last name** (apellido) · **Here's your key** (aquí tiene su llave) · **You're welcome** (de nada) · El cuarto 214 se dice *two one four* o *two fourteen*.

@roleplay Check-in at a hotel
situation: Llegas a un hotel en Nueva York. Tienes una reservación.
you: Una turista amable (¡con tu nombre real!).
goal: Saluda según la hora y di que tienes una reservación.
goal: Di y deletrea tu nombre y tu apellido.
goal: Da las gracias y despídete.
moves: Good morning / Good evening! · I have a reservation. · My name is… · It's L-O-P-E-Z. · Thank you! · Have a nice day!
swap: Ahora tú eres la recepcionista y tu profesor es el turista.
them: Recepcionista muy amable. Pide el nombre, pide que lo deletree y da el número de cuarto y la llave.
check: Saluda y se despide de forma adecuada a la hora (*Good evening*).
check: Deletrea sin confundir la E con la I, ni la G con la J.
check: Dice siempre el sujeto (*I have…, My name is…*).
""")

U[('a1_1', 2)] = (425, "25 | Speaking + Real life | Entrevista para llenar fichas (speaking y la ficha del writing). Diálogo *Signing up at the gym* y role-play *Signing up*; luego cambian papeles y ella llena tu ficha.", """
@dialogue "Signing up at the gym"
setting: Valeria quiere inscribirse en un gimnasio en Houston. El chico de la recepción llena una ficha con sus datos.
Clerk: Hi! Do you want to sign up?
Valeria: Yes, please.
Clerk: OK. What's your first name?
Valeria: Valeria.
Clerk: And your last name?
Valeria: López. L-O-P-E-Z.
Clerk: Where are you from?
Valeria: I'm from Mexico.
Clerk: What's your phone number?
Valeria: It's 713 555 0148.
Clerk: And your email address?
Valeria: It's vale.lopez@gmail.com.
Clerk: Great. Welcome to the gym!
notice: **first name** (nombre) · **last name** (apellido) · **sign up** (inscribirse) · El teléfono se dice número por número: *seven one three, five five five…* · En el correo, @ = *at* y . = *dot*.

@roleplay Signing up
situation: Te quieres inscribir a una clase de yoga en Toronto. La recepcionista llena tu ficha.
you: Tú misma, con tus datos reales (o inventados, si prefieres).
goal: Contesta todas las preguntas de la ficha.
goal: Deletrea tu apellido y tu correo.
goal: Al final, pregunta tú algo: *What time is the class?*
moves: My first name is… · My last name is… · It's L-O-P-E-Z. · I'm from… · It's… (teléfono) · It's … at … dot com.
swap: Ahora tú llenas la ficha de tu profesor.
them: Recepcionista con una ficha: *first name, last name, nationality, phone number, email, age*.
check: Contesta con frases completas (*I'm from…, It's…*).
check: Dice el teléfono número por número y el correo con *at* y *dot*.
check: Al cambiar papeles, pregunta bien con *What's…? / Where…? / How old…?*
""")

U[('a1_1', 3)] = (612, "15 | Real life + cierre | Diálogo *How much is this?* y role-play en el puesto de recuerdos, con objetos reales y precios en papelitos. Tarea de los post-its.", """
@dialogue "How much is this?"
setting: Valeria está de vacaciones en Los Ángeles y compra recuerdos en un puesto del mercado.
Seller: Hi there! Can I help you?
Valeria: Yes. How much is this mug?
Seller: That one? It's eight dollars.
Valeria: And these T-shirts?
Seller: Those are fifteen dollars each.
Valeria: Do you have this T-shirt in blue?
Seller: Yes, here you are.
Valeria: Great. The blue T-shirt and the mug, please.
Seller: That's twenty-three dollars.
notice: **How much is this…?** (una cosa) · **How much are these…?** (varias) · **each** (cada uno) · **here you are** (aquí tiene) · **That's…** (son… — el total).

@roleplay At a souvenir stall
situation: Estás en un mercado de San Francisco y quieres comprar 3 recuerdos para tu familia. Tienes 40 dólares.
you: Una turista que pregunta precios y colores.
goal: Pregunta el precio de 3 cosas: una que tienes en la mano y dos que están lejos.
goal: Pide un color diferente.
goal: Compra sin pasarte de 40 dólares.
moves: How much is this / that…? · How much are these / those…? · Do you have it in…? · I'd like… · Here you are.
swap: Tú eres la vendedora. Pon precios y colores.
them: Vendedor de un puesto: llaveros ($5), tazas ($8), playeras ($15), gorras ($12), imanes ($3).
check: Usa *this / that* en singular y *these / those* en plural.
check: Dice bien los precios (*fifteen*, no *fifty*).
check: Pone el color antes de la cosa (*a blue cap*).
""")

U[('a1_1', 4)] = (779, "25 | Speaking + Real life | Diálogo *Is that your sister?* y role-play con fotos reales de las familias de los dos (sustituye la presentación de 2–3 min). Juego *Guess who!*. Lectura + Ej. 5.", """
@dialogue "Is that your sister?"
setting: Valeria está en la fiesta de cumpleaños de su amiga Amy, en Chicago. Amy le enseña fotos en su celular.
Amy: Look, this is my family.
Valeria: Oh, nice! Is that your sister?
Amy: Yes, that's Kate. She's a teacher.
Valeria: She has beautiful eyes! And who's this?
Amy: That's my brother, Tom. He has two kids.
Valeria: Aww, they're cute! What are their names?
Amy: Leo and Mia. What about you? Do you have any brothers or sisters?
Valeria: Yes, I have one brother. His name is Diego.
notice: **Is that your…?** · **Who's this?** · **What are their names?** · **Do you have any brothers or sisters?** · **his** name (de él) / **her** name (de ella) / **their** names (de ellos).

@roleplay Family photos
situation: Estás en una fiesta en Seattle. Una persona nueva te enseña fotos de su familia y luego te pregunta por la tuya.
you: Tú, con tu familia real (usa las fotos de tu celular).
goal: Pregunta quién es quién en sus fotos.
goal: Di algo amable de cada persona.
goal: Presenta a 3 personas de tu familia con *his / her*.
moves: Who's this? · Is that your…? · What's his / her name? · He / She has… · This is my… · Her name is…
swap: Ahora tú enseñas primero tus fotos.
them: Invitado/a amigable con 4 fotos de su familia (tu familia real sirve).
check: Usa *his* para hombres y *her* para mujeres (según el dueño, no la cosa).
check: Usa *has* con *he / she*.
check: Hace preguntas, además de contestar.
""")

U[('a1_1', 5)] = (938, "25 | Real life + lectura | Diálogo *What time do you open?* y role-play de la llamada al museo (10 min). Lectura: ella \"es\" la enfermera y contesta (Ej. 5). La entrevista *What time do you…?* y *Find 3 differences* quedan para el warm-up del siguiente sábado.", """
@dialogue "What time do you open?"
setting: Valeria está de visita en Washington, D. C., y llama a un museo para preguntar el horario.
Staff: Good morning, City History Museum.
Valeria: Hi! What time do you open today?
Staff: We open at 10 and close at 5:30.
Valeria: Are you open on Mondays?
Staff: No, we're closed on Mondays.
Valeria: OK. Do you have guided tours?
Staff: Yes, we do. At 11 a.m. and at 3 p.m.
Valeria: Do the tours cost extra?
Staff: No, they don't. They're free.
Valeria: Great, thank you!
notice: **What time do you open / close?** · **Are you open on…?** · **Do you have…?** → *Yes, we do. / No, we don't.* · **at** + hora, **on** + día.

@roleplay Calling a museum
situation: Quieres visitar un museo en Boston el sábado. Llamas para preguntar el horario, el precio y si hay visitas guiadas.
you: Una turista organizada (¡anota las respuestas!).
goal: Pregunta a qué hora abre y a qué hora cierra.
goal: Pregunta si abre el domingo y cuánto cuesta.
goal: Pregunta a qué hora es la visita guiada.
moves: What time do you open / close? · Are you open on…? · How much is a ticket? · Do you have…? · What time is…?
swap: Ahora tú trabajas en el museo; inventa el horario.
them: Recepcionista del museo. Horario: de martes a domingo, de 9:30 a 5:00; boleto: $20; visitas guiadas a las 10:30 y a las 2:15.
check: Forma las preguntas con *do* (*What time do you…?*).
check: Usa *at* con horas y *on* con días.
check: Repite las horas para confirmar (*At 10:30?*).
""")

U[('a1_1', 6)] = (1124, "25 | Real life + lectura | Diálogo *What do you do?* y role-play *Small talk at work* (12 min). Juego *What's my job?* (2 rondas). Lectura de Mark y Lucía + Ej. 6.", """
@dialogue "What do you do?"
setting: Valeria está en un congreso de enfermería en Miami. En la fila del café conoce a Sam.
Sam: Hi! I'm Sam.
Valeria: Hi, Sam. I'm Valeria. Nice to meet you.
Sam: Nice to meet you too. What do you do?
Valeria: I'm a nurse. I work in a hospital in Guadalajara. And you?
Sam: I'm a physical therapist. My wife is a nurse too!
Valeria: Really? Where does she work?
Sam: She works at a children's hospital. She loves it.
Valeria: That's great!
notice: **What do you do?** = ¿a qué te dedicas? · **I'm a nurse** (con *a*) · **Where does she work?** · **She works / She loves** (con -s) · **And you?** para devolver la pregunta.

@roleplay Small talk at work
situation: Es tu primer día en un curso en Vancouver. En el descanso conoces a otra persona.
you: Tú, con tu trabajo real.
goal: Preséntate y pregunta a qué se dedica.
goal: Pregunta por alguien de su familia (*What does your husband / wife do?*).
goal: Cuenta qué hace alguien de tu familia.
moves: Nice to meet you. · What do you do? · Where do you work? · What does he / she do? · He works… · She doesn't work… · And you?
swap: Ahora tú empiezas la conversación.
them: Una persona amable del curso: es chef, trabaja en un hotel y su esposa es abogada.
check: Usa *a / an* con las profesiones.
check: Usa la -s de tercera persona (*she works*) y *does* en las preguntas.
check: Mantiene la conversación con *And you?*
""")

U[('a1_2', 1)] = (165, "15 | Real life + cierre | Diálogo *I love dancing!* y role-play *A new class* (10 min). Tarea: el ranking de actividades y el writing van de tarea.", """
@dialogue "I love dancing!"
setting: Valeria quiere tomar una clase de baile en un centro comunitario de Austin. Habla con la instructora.
Instructor: Hi! Are you here for the salsa class?
Valeria: Yes! I love dancing, but I'm not very good.
Instructor: Don't worry! How often do you dance?
Valeria: Hmm, I hardly ever dance. Sometimes at parties.
Instructor: That's OK. The class is on Tuesdays and Thursdays at seven.
Valeria: Great. Do you have bachata classes too?
Instructor: Yes, on Saturdays. Do you like bachata?
Valeria: I love it!
notice: **I love dancing** (con -ing) · **How often…?** · **I hardly ever…** (casi nunca) · **on Tuesdays** (los martes) · **I love it!**

@roleplay A new class
situation: Quieres inscribirte a una actividad nueva en un centro comunitario (baile, yoga, cocina o pintura). Hablas con el instructor.
you: Una persona con ganas de probar algo nuevo.
goal: Di qué te gusta y qué no te gusta hacer.
goal: Pregunta qué días y a qué hora es la clase.
goal: Di con qué frecuencia puedes ir.
moves: I love / like / don't like …-ing · I usually… · I hardly ever… · How often…? · What days…? · once / twice a week
swap: Ahora tú eres la instructora y tu profesor quiere inscribirse.
them: Instructor/a amable que pregunta *Do you like…? How often do you…?*
check: Usa -ing después de *love / like / hate*.
check: Pone el adverbio de frecuencia antes del verbo (*I usually go*).
check: Usa *on* con los días.
""")

U[('a1_2', 2)] = (375, "30 | Real life + role-play | Diálogo *A latte for Valeria* y role-play en la cafetería (10 min). Luego *Sunny Side Café*: tú eres el mesero (luego al revés) con el menú de la lectura; incluyan precios, cuenta y propina. Ej. 6.", """
@dialogue "A latte for Valeria"
setting: Valeria pide un café en una cafetería de Nueva York. Ahí se pide en la barra y te preguntan tu nombre para escribirlo en el vaso.
Barista: Hi! What can I get you?
Valeria: Hi! Can I have a latte, please?
Barista: Sure. What size? Small, medium or large?
Valeria: Medium, please. And I'd like a blueberry muffin.
Barista: For here or to go?
Valeria: To go, please.
Barista: Can I get a name for the order?
Valeria: Valeria. V-A-L-E-R-I-A.
Barista: That's $9.75.
Valeria: Here you are.
Barista: Thanks! Your order is ready at the end of the counter.
notice: **What can I get you?** (¿qué le sirvo?) · **Can I have…? / I'd like…** · **For here or to go?** (¿para tomar aquí o para llevar?) · **Can I get a name?** (para el vaso) · **Here you are** (aquí tiene).

@roleplay At the coffee shop
situation: Estás en una cafetería de Chicago. Quieres un café y algo de comer. Tienes 15 dólares.
you: Una clienta educada (¡nada de *I want*!).
goal: Pide una bebida (con tamaño) y algo de comer.
goal: Di si es para tomar ahí o para llevar.
goal: Deletrea tu nombre para el vaso y paga.
moves: Can I have…? · I'd like… · Small / medium / large, please. · For here. / To go. · How much is it? · Here you are.
swap: Ahora tú eres la barista.
them: Barista rápido y amable. Menú: coffee $3 / $4 / $5; latte $4.50 / $5.25 / $6; tea $3; muffin $3.75; bagel $4.
check: Pide con *Can I have…? / I'd like…*, nunca con *I want*.
check: Entiende el total y paga.
check: Deletrea su nombre sin errores.
""")

U[('a1_2', 3)] = (566, "30 | Ciudad + Real life | Diálogo *Excuse me, is there a pharmacy near here?* (5 min). Role-play con Google Maps de su colonia: tú das direcciones y ella sigue el camino con el dedo; luego al revés. Ej. 5. Lectura + Ej. 6.", """
@dialogue "Excuse me, is there a pharmacy near here?"
setting: Valeria está en el centro de San Diego y necesita una farmacia. Le pregunta a un señor en la calle.
Valeria: Excuse me! Is there a pharmacy near here?
Man: Yes, there is. Go straight on this street.
Valeria: OK.
Man: Then turn left at the bank. The pharmacy is next to a café.
Valeria: Straight, then left at the bank. Is it far?
Man: No, it's about five minutes on foot.
Valeria: Thank you so much!
Man: You're welcome.
notice: **Excuse me!** para llamar la atención · **Is there a… near here?** · **Go straight / Turn left at…** · **next to** (al lado de) · Repite las instrucciones para confirmar: *Straight, then left?*

@roleplay Asking for directions
situation: Estás en el centro de una ciudad que no conoces (usen el mapa del libro o Google Maps). Necesitas un cajero automático (*ATM*), una farmacia y una parada de autobús.
you: Una turista perdida, pero muy educada.
goal: Pregunta si hay cada lugar cerca.
goal: Repite las instrucciones para confirmar.
goal: Pregunta si está lejos y da las gracias.
moves: Excuse me! · Is there a… near here? · Where's the…? · Sorry, can you repeat that? · Is it far? · Thank you so much!
swap: Ahora tú das las direcciones y tu profesor pregunta.
them: Una persona local con el mapa. Da instrucciones de 2–3 pasos con *go straight, turn left / right, next to, across from*.
check: Pregunta con *Is there a…?* (no *There is…?*).
check: Confirma repitiendo las instrucciones.
check: Entiende *left / right* sin dudar (¡que señale con la mano!).
""")

U[('a1_2', 4)] = (721, "30 | Real life + lectura | Diálogo *Can I pay by card?* y role-play en el hotel (12 min). Juego *Talent quiz* (8 min). Lectura de la familia Ramírez + Ej. 6.", """
@dialogue "Can I pay by card?"
setting: Valeria está en un café en Portland. Quiere sentarse, usar el wifi y pagar con tarjeta.
Valeria: Excuse me, can I sit here?
Man: Sure, go ahead.
Valeria: Thanks!
Valeria: Excuse me, can I use the Wi-Fi?
Waitress: Yes, of course. The password is on the menu.
Valeria: Great. And can I pay by card?
Waitress: Sorry, you can't pay by card today. The machine is broken.
Valeria: Oh, no problem. I can pay in cash.
Waitress: Thank you!
notice: **Can I…?** para pedir permiso · **Sure / Of course / Go ahead** = sí · **Sorry, you can't…** = no · **by card** (con tarjeta) / **in cash** (en efectivo).

@roleplay Can I…?
situation: Estás de viaje en un hotel de Las Vegas. Necesitas varias cosas en la recepción.
you: Una huésped educada.
goal: Pide permiso para 3 cosas: dejar tu maleta después del *check-out*, usar el gimnasio y pagar con tarjeta.
goal: Pide un favor: *Can you call a taxi for me?*
goal: Reacciona con cortesía si te dicen que no.
moves: Can I…? · Can you…, please? · Thank you so much! · Oh, OK. No problem.
swap: Ahora tú eres la recepcionista: contesta que sí a unas cosas y que no a otras.
them: Recepcionista amable: puede guardar la maleta y pedir el taxi, pero el gimnasio está cerrado hoy.
check: Usa *Can I…?* para pedir permiso y *Can you…?* para pedir favores.
check: No pone *to* después de *can* (*Can I pay…?*, no *Can I to pay…?*).
check: Responde con cortesía a un "no".
""")

U[('a1_2', 5)] = (884, "15 | Real life + cierre | Diálogo *I'm looking for a jacket* y role-play en la tienda de ropa (10 min). El writing del mensaje de vacaciones va de tarea.", """
@dialogue "I'm looking for a jacket"
setting: Valeria está en una tienda de ropa en Denver. Hace mucho frío y necesita una chamarra.
Clerk: Hi! Can I help you?
Valeria: Yes, I'm looking for a jacket. It's really cold today!
Clerk: It is! What size are you?
Valeria: Medium, I think.
Clerk: How about this one? It's very warm.
Valeria: It's nice. Can I try it on?
Clerk: Of course. The fitting rooms are over there.
(Unos minutos después)
Clerk: How is it?
Valeria: It's perfect. How much is it?
Clerk: It's $89, but it's on sale today: $65.
Valeria: Great! I'll take it.
notice: **I'm looking for…** (busco… — presente continuo) · **What size are you?** · **Can I try it on?** (¿me la puedo probar?) · **on sale** (en oferta) · **I'll take it** (me la llevo).

@roleplay Shopping for clothes
situation: Estás en una tienda de Nueva York en invierno. Necesitas una chamarra o un suéter, y unos guantes. Tienes 120 dólares.
you: Una clienta que sabe lo que quiere.
goal: Explica qué buscas y por qué (*It's snowing!*).
goal: Di tu talla y el color que quieres, y pide probártelo.
goal: Pregunta el precio y decide.
moves: I'm looking for… · I'm a size… · Do you have it in black? · Can I try it on? · How much is it? · I'll take it. / I'm just looking, thanks.
swap: Ahora tú eres la vendedora.
them: Vendedor/a. Tiene chamarras ($95, y una de $140 en oferta a $110), suéteres ($45) y guantes ($20). Tallas S, M y L.
check: Usa *I'm looking for…* (presente continuo).
check: Usa bien colores y tallas (*a black jacket, size medium*).
check: Pide probarse la ropa y pregunta el precio.
""")

U[('a1_2', 6)] = (1074, "25 | Real life + lectura | Diálogo *How was your weekend?* y role-play *Monday morning* con su fin de semana real (12 min). Juego del detective (5 min). Lectura + Ej. 6.", """
@dialogue "How was your weekend?"
setting: Valeria hace un intercambio en un hospital de Dallas. Es lunes y su compañera Jen le pregunta por el fin de semana.
Jen: Hi, Valeria! How was your weekend?
Valeria: It was great, thanks! On Saturday I went to a concert.
Jen: Oh, cool! Who did you see?
Valeria: A Mexican band. It was amazing! And you?
Jen: It was quiet. I stayed at home and watched movies.
Valeria: That sounds nice. Did you go out on Sunday?
Jen: Yes, I had lunch with my parents.
notice: **How was your weekend?** (se contesta con *It was…*) · **I went / I stayed / I watched** · **Did you…?** · **That sounds nice!** para reaccionar.

@roleplay Monday morning
situation: Es lunes y llegas al trabajo (o a la escuela). Un compañero te pregunta por tu fin de semana.
you: Tú, con tu fin de semana real (o uno inventado, más emocionante 😄).
goal: Cuenta 3 cosas que hiciste el fin de semana.
goal: Pregunta por el fin de semana de tu compañero.
goal: Reacciona con interés.
moves: How was your weekend? · It was great / OK / quiet. · I went… / I had… / I watched… · Did you…? · Really? · That sounds nice / fun!
swap: Ahora tú preguntas primero.
them: Compañero/a de trabajo simpático. Su fin de semana: fue a la playa, comió mariscos y vio un partido.
check: Usa el pasado de regulares (*watched*) e irregulares (*went, had, ate*).
check: Pregunta con *Did you…?* + el verbo en forma base.
check: Reacciona (*Really? That sounds fun!*).
""")

for (f, k), (row, text, real) in U.items():
    (P / f'{f}_{k}.py').write_text(f'LINES = {{{row}: {text!r}}}\nREAL = {real!r}\n', encoding='utf-8')
print(len(U), 'parches A1 escritos')
