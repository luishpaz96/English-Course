"""Genera los parches Real life de A2 (p1/a2_1_k.py, a2_2_k.py): un giro secreto por role-play."""
import pathlib
P = pathlib.Path('/home/claude/p1')
U = {}

U[('a2_1', 1)] = (201, "30 | Speaking + Real life | Ella cuenta su mejor viaje con fotos (3 min). Diálogo *Checking in for a flight* y role-play en el mostrador, con tu giro (12 min). Lectura *A trip to remember* + Ej. 6.", """
@dialogue "Checking in for a flight"
setting: Valeria vuela de Los Ángeles a Vancouver. Está en el mostrador de la aerolínea.
Agent: Good morning. Where are you flying today?
Valeria: To Vancouver.
Agent: Can I see your passport, please?
Valeria: Here you are.
Agent: Thank you. Are you checking any bags?
Valeria: Yes, one suitcase.
Agent: Did you pack it yourself?
Valeria: Yes, I did.
Agent: Would you like a window or an aisle seat?
Valeria: A window seat, please.
Agent: Here's your boarding pass. Boarding is at 10:40, at gate 23.
Valeria: Thank you!
notice: **Are you checking any bags?** (¿va a documentar maletas?) · **Did you pack it yourself?** → *Yes, I did.* · **window / aisle seat** (ventana / pasillo) · **boarding pass** (pase de abordar) · **gate** (sala).

@roleplay At the check-in desk
situation: Vas de la Ciudad de México a Chicago y estás en el mostrador para documentar.
you: Una viajera con una maleta grande y una de mano.
goal: Da tus documentos y contesta las preguntas de seguridad.
goal: Pide el asiento que prefieres.
goal: Confirma la hora de abordar y la sala.
moves: Here you are. · Yes, I did. / No, I didn't. · Can I have a window / an aisle seat? · What time is boarding? · Which gate is it?
swap: Ahora tú eres la agente de la aerolínea.
them: Agente de aerolínea, eficiente y formal.
twist: La maleta pesa 26 kilos y el límite es de 23: dile que tiene que pagar 75 dólares o sacar cosas. Ella debe preguntar qué opciones tiene y decidir.
check: Contesta las preguntas en pasado con respuestas cortas (*Yes, I did*).
check: Pide con cortesía (*Can I have…?*).
check: Resuelve el problema de la maleta sin bloquearse.
""")

U[('a2_1', 2)] = (375, "30 | Storytelling + Real life | Mr. Bean sin sonido: ella lo cuenta en pasado con *while, when, suddenly* (8 min). Diálogo *Someone stole my bag* y role-play en la estación de policía, con tu giro (12 min). Lectura *The worst first date* + Ej. 6 (10 min).", """
@dialogue "Someone stole my bag"
setting: A Valeria le robaron la bolsa en un café de San Francisco. Va a la estación de policía.
Officer: Good afternoon. How can I help you?
Valeria: Someone stole my bag about an hour ago.
Officer: I'm sorry to hear that. Where were you?
Valeria: I was having a coffee at a café on Market Street.
Officer: What were you doing when it happened?
Valeria: I was looking at my phone. My bag was on the chair next to me.
Officer: Did you see the person?
Valeria: Yes. A tall man was standing near my table. He left very quickly.
Officer: What does the bag look like?
Valeria: It's a small black leather bag. My wallet and my keys were in it.
Officer: OK. Please fill in this form.
notice: **What were you doing when it happened?** (pasado continuo + pasado simple) · **was standing / left quickly** · **What does it look like?** (¿cómo es?) · **fill in a form** (llenar un formulario).

@roleplay At the police station
situation: Te robaron la mochila en el metro de Nueva York. Vas a la estación de policía a reportarlo.
you: Una turista nerviosa, pero que da todos los detalles.
goal: Explica qué pasó, dónde estabas y qué estabas haciendo.
goal: Describe la mochila y lo que había dentro.
goal: Describe a la persona que viste.
moves: Someone stole my… · I was …-ing when… · While I was…, … · It's a small / big… bag. · There was / were… in it. · He / She was wearing…
swap: Ahora tú eres la policía.
them: Policía paciente que pregunta: *Where were you? What were you doing? What time was it? What does it look like?*
twist: Pregúntale por un número de teléfono local. Ella no tiene (¡su celular estaba en la mochila!): debe explicar el problema y dar otra forma de contacto (el hotel o un correo).
check: Usa *was / were* + -ing para el escenario y el pasado simple para la acción.
check: Describe con los adjetivos en orden (*a small black bag*).
check: Resuelve el giro del teléfono.
""")

U[('a2_1', 3)] = (542, "30 | Real life + lectura | Diálogo *Which plan is better?* y role-play en la tienda de celulares, con tu giro (12 min). Comparación rápida de ciudades (5 min). Lectura *Mexico City or Guadalajara?* + Ej. 6. (*Couple superlatives* queda para el próximo warm-up.)", """
@dialogue "Which plan is better?"
setting: Valeria va a vivir unos meses en Toronto y necesita un plan de celular. Está en una tienda de telefonía.
Clerk: Hi! How can I help you?
Valeria: Hi. I need a phone plan. Which one is the best for me?
Clerk: Well, the Basic plan is the cheapest: $35 a month with 10 gigs of data.
Valeria: And the other ones?
Clerk: The Plus plan is a bit more expensive, $50, but you get 40 gigs.
Valeria: Hmm. Is it as fast as the Premium plan?
Clerk: Not really. The Premium is faster, but it's much more expensive: $75.
Valeria: I use a lot of data, but I don't need the fastest one. I'll take the Plus.
notice: **the cheapest / the best** (superlativos) · **a bit more expensive / much more expensive** · **Is it as fast as…?** · **I'll take…** (me quedo con…) · **gigs** = gigas.

@roleplay Choosing a phone plan
situation: Te vas a vivir 6 meses a Chicago y necesitas un plan de celular. Tu presupuesto es de 60 dólares al mes.
you: Una clienta que compara todo antes de decidir.
goal: Pregunta por 3 planes y compáralos (precio, datos, velocidad).
goal: Explica qué necesitas (videollamadas a México, redes sociales…).
goal: Elige uno y explica por qué.
moves: Which one is cheaper / better? · Is it as… as…? · It's a bit / much more… · the cheapest / the best… · I'll take…
swap: Ahora tú eres la vendedora y quieres vender el plan más caro.
them: Vendedor/a. Planes: Basic $30 (5 GB); Smart $55 (30 GB, con llamadas a México incluidas); Max $80 (ilimitado).
twist: Cuando ya haya elegido, dile que el plan Smart requiere un contrato de 2 años. Ella debe preguntar si hay otra opción sin contrato.
check: Usa bien comparativos y superlativos (*cheaper, the best*; nunca *more cheaper*).
check: Usa *(not) as… as*.
check: Justifica su decisión.
""")

U[('a2_1', 4)] = (720, "30 | Real life + lectura | Diálogo *Are you free on Saturday?* (5 min). Role-play de invitaciones por teléfono con la tarjeta, con tu giro (Ej. 5 + role-play, 12 min). Lectura *New Year's resolutions* + Ej. 6.", """
@dialogue "Are you free on Saturday?"
setting: Valeria llama por teléfono a su amiga Megan, que vive en Austin, para invitarla a salir.
Megan: Hello?
Valeria: Hi, Megan! It's Valeria. Are you free on Saturday?
Megan: Hmm, I'm working in the morning. Why?
Valeria: I'm going to see a concert in the park in the afternoon. Would you like to come?
Megan: I'd love to! What time does it start?
Valeria: At five. How about meeting at the café next to the park at 4:30?
Megan: Perfect. I'm having lunch with my sister, but I can come after that.
Valeria: Great! See you on Saturday!
notice: **Are you free on…?** · **I'm working / I'm having lunch…** (citas ya organizadas) · **I'm going to…** (un plan) · **Would you like to come?** · **How about …-ing?** · **I'd love to!**

@roleplay A phone invitation
situation: Quieres invitar a alguien a hacer algo este fin de semana (cine, una comida, un concierto). Llamas por teléfono.
you: Una persona entusiasta que no se rinde fácilmente.
goal: Pregunta si tu amigo está libre y explica tu plan.
goal: Si no puede, propón otro día u otra hora.
goal: Confirmen el lugar y la hora.
moves: Are you free on…? · I'm going to… · Would you like to come? · How about…? · What about Sunday? · See you on…!
swap: Ahora tú recibes la invitación, y tienes la agenda llena.
them: Amigo/a con agenda: el sábado *I'm working until 3* e *I'm having dinner with my parents at 8*; el domingo, libre en la tarde.
twist: Acepta, pero a mitad de la llamada di que acabas de acordarte de algo: *Oh no, I'm taking my cat to the vet at that time!* Ella debe proponer otro horario.
check: Usa el presente continuo para las citas (*I'm meeting…*).
check: Usa *going to* para su plan.
check: Propone alternativas con *How about…? / What about…?*
""")

U[('a2_1', 5)] = (888, "25 | Speaking + Real life | Diálogo *I'd like to book a table* y role-play por teléfono, con tu giro (12 min). *Fortune teller* (5 min). Contrato de promesas (Ej. 5).", """
@dialogue "I'd like to book a table"
setting: Valeria llama a un restaurante en San Diego para reservar una mesa para el cumpleaños de su novio.
Host: Good evening, Ocean Grill. How can I help you?
Valeria: Hi! I'd like to book a table for Saturday, please.
Host: Sure. For how many people?
Valeria: For two. At eight o'clock, if possible.
Host: Let me check… I'm sorry, we're full at eight. We have a table at 7:30 or at 9.
Valeria: OK, I'll take the table at 7:30.
Host: Great. Can I have your name and phone number?
Valeria: Valeria López, 619 555 0172. Oh, and it's my boyfriend's birthday.
Host: Lovely! I'll put a candle on his dessert.
Valeria: Thank you so much!
notice: **I'd like to book a table** · **For how many people?** · **I'll take…** (decisión en el momento) · **I'll put…** (un ofrecimiento) · El teléfono se dice número por número.

@roleplay Booking a table
situation: Quieres reservar una mesa en un restaurante elegante de Nueva York para una cena especial con amigos.
you: La organizadora de la cena: 5 personas, el viernes a las 8:30.
goal: Reserva la mesa (día, hora y número de personas).
goal: Da tu nombre (deletréalo) y tu teléfono.
goal: Pide algo especial (una mesa en la terraza, un pastel, una silla para bebé…).
moves: I'd like to book a table for… · At…, if possible. · I'll take… · Could you…? · We might be six. · Shall I…?
swap: Ahora tú trabajas en el restaurante.
them: Host del restaurante, muy profesional.
twist: Dile que el viernes solo hay mesa para 4 o lugares en la barra. Ella debe decidir en el momento (*I'll…*) o preguntar por otro día.
check: Usa *will* para decidir en el momento (*I'll take…*).
check: Usa *might* para lo que no es seguro (*We might be six*).
check: Confirma todos los datos al final.
""")

U[('a2_1', 6)] = (1049, "30 | Never have I ever + Real life | Juego *Never have I ever* (8 min). Diálogo *Have you been to the Grand Canyon?* y role-play en el módulo de tours, con tu giro (12 min). Lectura *My bucket list* + Ej. 6 (10 min).", """
@dialogue "Have you been to the Grand Canyon?"
setting: Valeria está en un hotel de Las Vegas y pregunta en el módulo de tours qué excursión hacer.
Agent: Hi! Are you looking for a tour?
Valeria: Yes. What do you recommend?
Agent: Have you been to the Grand Canyon?
Valeria: No, I haven't. I've seen photos, but I've never been there.
Agent: Then you have to go! We have a day trip by bus or a helicopter tour.
Valeria: Have you done the helicopter tour?
Agent: Yes, I have. I did it last year. It was amazing!
Valeria: How much is it?
Agent: The bus tour is $120 and the helicopter is $350.
Valeria: Hmm… I'll take the bus tour!
notice: **Have you been to…?** (experiencia) · **I've never been there** · **Have you done…? — Yes, I have. I did it last year.** (con fecha, pasado simple) · **What do you recommend?**

@roleplay At the tour desk
situation: Estás en Cancún y vas a la recepción del hotel a preguntar por tours. Tienes un día libre y 150 dólares.
you: Una viajera que quiere hacer algo que nunca ha hecho.
goal: Cuenta qué has hecho y qué nunca has hecho en otros viajes.
goal: Pregunta por 2–3 tours y si el agente los ha hecho.
goal: Elige un tour y resérvalo.
moves: Have you ever…? · I've never… · I've already… · Have you done it? · When did you go? · What was it like? · I'll take…
swap: Ahora tú eres la agente de tours.
them: Agente de tours. Opciones: snorkel en Isla Mujeres ($90), Chichén Itzá ($120), parque de cenotes ($140).
twist: Cuando ya haya elegido, dile que ese tour está lleno mañana. Ella debe preguntar por otro día o elegir otro tour.
check: Usa *Have you ever…?* y *I've never…* (sin doble negación).
check: Cambia al pasado simple cuando dice cuándo (*I went last year*).
check: Usa bien los participios (*been, done, seen*).
""")

U[('a2_2', 1)] = (153, "30 | Real life + lectura | Diálogo *Nobody has cleaned our room* y role-play en el hotel, con tu giro (12 min). Preguntas *How long have you…?* (5 min). Lectura *Big news!* + Ej. 6.", """
@dialogue "Nobody has cleaned our room"
setting: Valeria y su novio están en un hotel de Orlando. Regresan a las 4 de la tarde y su cuarto sigue sucio.
Valeria: Hi. I'm in room 512. Nobody has cleaned our room yet.
Receptionist: Oh, I'm sorry. Have you called housekeeping?
Valeria: Yes, I've already called twice, but nobody has come.
Receptionist: I apologize. They've just started on your floor.
Valeria: We've just come back from the park and we're very tired.
Receptionist: I understand. I'll send someone right now. And can I offer you a free breakfast tomorrow?
Valeria: That's very kind. Thank you.
notice: **Nobody has cleaned… yet** · **I've already called twice** · **They've just started** · **I apologize** (le pido disculpas) · Quejarse con calma y aceptar una compensación.

@roleplay A problem at the hotel
situation: Llegaste a tu hotel en Miami hace 2 horas. Ya pediste toallas y una almohada extra, y todavía no llegan. Además, el aire acondicionado no funciona.
you: Una huésped cansada, pero educada.
goal: Explica los problemas con *already, yet* y *just*.
goal: Pide una solución concreta.
goal: Acepta o negocia la compensación.
moves: I've already asked for… · …hasn't arrived yet. · I've just… · Could you…? · I'd like to change rooms. · That's very kind.
swap: Ahora tú eres la recepcionista, y no hay cuartos libres.
them: Recepcionista que se disculpa mucho: *I'm so sorry. I'll…*
twist: Dile que el técnico ya fue y que el aire "ya funciona". Ella debe explicar que acaba de revisar y que todavía no funciona (*I've just checked and it still doesn't work*).
check: Pone *already / yet / just / still* en su lugar.
check: Usa el presente perfecto (no el pasado) para lo reciente sin fecha.
check: Se queja con firmeza, pero con cortesía.
""")

U[('a2_2', 2)] = (333, "30 | Real life + lectura | Diálogo *At the pharmacy* y role-play en la farmacia, con tu giro (12 min). Role-play doctor y paciente con tarjetas (8 min). Lectura del diálogo + Ej. 6. (El consultorio *Dear Teacher* va de tarea.)", """
@dialogue "At the pharmacy"
setting: Valeria está en Seattle y tiene gripa. Va a una farmacia a pedir algo.
Pharmacist: Hi, how can I help you?
Valeria: Hi. I have a sore throat and a bad cough.
Pharmacist: How long have you had it?
Valeria: Since Monday. And I have a headache too.
Pharmacist: Do you have a fever?
Valeria: No, I don't think so.
Pharmacist: OK. You should take these tablets every six hours, and this syrup for the cough.
Valeria: Do I have to take them with food?
Pharmacist: Yes, you do. And you shouldn't drive after the syrup. It can make you sleepy.
Valeria: Got it. Thank you!
notice: **I have a sore throat / a cough / a headache** · **How long have you had it?** · **You should… / You shouldn't…** · **Do I have to…?** · **every six hours** (cada seis horas).

@roleplay At the pharmacy
situation: Estás de viaje en Boston y te sientes mal (tú eliges: gripa, dolor de estómago o una alergia). Vas a la farmacia.
you: Una turista que se siente mal y quiere entender bien las instrucciones.
goal: Explica tus síntomas y desde cuándo los tienes.
goal: Pide algo para sentirte mejor.
goal: Pregunta cómo tomar la medicina y qué no debes hacer.
moves: I have a… · I feel… · Since… · What should I take? · How often do I have to take it? · Can I…? · Should I see a doctor?
swap: Ahora tú eres la farmacéutica.
them: Farmacéutico/a profesional que da instrucciones claras con *should / have to / mustn't*.
twist: Dile que esa medicina necesita receta (*You need a prescription for this.*). Ella debe pedir otra opción sin receta o preguntar dónde hay un doctor.
check: Describe sus síntomas con *I have a…* (¡no *I'm constipated* para la gripa! 😄).
check: Pregunta con *Should I…? / Do I have to…?*
check: Repite las instrucciones para confirmar.
""")

U[('a2_2', 3)] = (514, "30 | Real life + lectura | Diálogo *I think there's a mistake* y role-play en la caja, con tu giro (12 min). Compra y devolución en la tienda (Ej. 5, 6 min). Lectura *Five easy ways to save money* + Ej. 6.", """
@dialogue "I think there's a mistake"
setting: Valeria está pagando en un supermercado de Chicago y el total le parece demasiado alto.
Cashier: That's $64.80, please.
Valeria: Sorry, that seems too much. Can I see the receipt?
Cashier: Sure, here you are.
Valeria: Look, the strawberries were on sale: two for $5. But you charged $4.99 each.
Cashier: Oh, you're right. Let me fix that.
Valeria: And I only bought one bag of rice, not two.
Cashier: Sorry about that! The new total is $55.83.
Valeria: Great. Can I pay by card?
Cashier: Of course. Would you like a bag?
Valeria: No, thanks. I have enough bags.
notice: **That seems too much** · **I think there's a mistake** · **you charged…** (me cobró…) · **on sale** (en oferta) · **two for $5** (dos por 5 dólares) · **I have enough…**

@roleplay At the checkout
situation: Estás pagando en una tienda de ropa de Los Ángeles. Compraste 3 cosas en oferta, pero el total es más alto de lo que esperabas.
you: Una clienta atenta, que revisa el recibo.
goal: Di que hay un error y explica cuál es.
goal: Pide que corrijan el precio.
goal: Paga y pide el recibo correcto.
moves: Sorry, I think there's a mistake. · This was on sale. · You charged me twice for… · It's too much. · Can I see the receipt? · Can I pay…?
swap: Ahora tú eres la cajera.
them: Cajero/a: cobró una blusa al precio normal ($40 en vez de $28) y cobró dos veces unos calcetines ($6).
twist: Dile que la oferta terminó ayer. Ella debe señalar el letrero de la tienda (*The sign says…*) o pedir hablar con el gerente (*Can I speak to the manager?*).
check: Usa bien *too much / too many / enough*.
check: Explica el problema con cortesía y claridad.
check: No se rinde con el giro de la oferta.
""")

U[('a2_2', 4)] = (685, "25 | Real life + lectura | Diálogo *I need something that…* y role-play en la tienda de electrónica, con tu giro (12 min). Lectura *The perfect partner?* + Ej. 6 y *What do you look for in a partner?* 😊", """
@dialogue "I need something that…"
setting: Valeria está en una tienda de electrónica en Houston. Necesita unos audífonos para el gimnasio.
Clerk: Hi! Are you looking for anything in particular?
Valeria: Yes. I need headphones that don't fall out when I run.
Clerk: OK. These are the ones that most runners buy. They're waterproof.
Valeria: Do they have a microphone? I want something that I can use for calls too.
Clerk: Yes, they do. And this is the case that charges them.
Valeria: How long does the battery last?
Clerk: About eight hours.
Valeria: Great. Can I return them if they're not comfortable?
Clerk: Sure, within 30 days, with the receipt.
Valeria: Perfect, I'll take them.
notice: **I need something that…** · **the ones that most runners buy** · **the case that charges them** · Si no sabes cómo se llama algo, descríbelo: *a thing that… / something which…*

@roleplay I need something that…
situation: Estás en una tienda de electrónica en Toronto, pero no sabes cómo se llaman en inglés las cosas que necesitas: un adaptador de enchufe, una funda para tu celular y un cargador portátil.
you: Una clienta que describe lo que necesita sin saber la palabra exacta.
goal: Describe cada cosa con *something that… / a thing which…*
goal: Pregunta por las características y el precio.
goal: Elige y paga.
moves: I need something that… · It's a thing which… · I'm looking for the one that… · Which one is…? · Is this the one that…?
swap: Ahora tú eres la vendedora; tu profesor describe las cosas.
them: Vendedor/a que al principio entiende poco y hace preguntas: *Do you mean…?*
twist: Trae primero la cosa equivocada (un cable en vez de un adaptador). Ella debe explicarlo otra vez con otras palabras: *No, I mean the thing that…*
check: Usa bien *who / which / that / where*.
check: Reformula cuando no la entienden.
check: No repite el sujeto (*a thing that charges…*, no *that it charges…*).
""")

U[('a2_2', 5)] = (853, "30 | Real life + lectura | Diálogo *I'd like to open an account* y role-play en el banco, con tu giro (12 min). *Then and now* (8 min). Lectura de Rosa + Ej. 5.", """
@dialogue "I'd like to open an account"
setting: Valeria se acaba de mudar a Canadá por trabajo y quiere abrir una cuenta en un banco de Calgary.
Banker: Good morning. How can I help you?
Valeria: Good morning. I'd like to open a bank account.
Banker: Of course. Have you had an account with us before?
Valeria: No. I used to have an account in Mexico, but I'm new here.
Banker: No problem. I need to see your passport and your work permit.
Valeria: Here you are. I'm also interested in getting a credit card.
Banker: OK. We can start with a debit card, and after three months you can apply for a credit card.
Valeria: That sounds good. Do I need to deposit any money today?
Banker: Yes, a minimum of $100.
Valeria: OK. I'd prefer to do it in cash.
notice: **I'd like to open…** · **I used to have…** · **I'm interested in getting…** (preposición + -ing) · **I need to…** · **apply for** (solicitar) · **I'd prefer to…**

@roleplay Opening a bank account
situation: Te mudaste a Dallas por un año y necesitas abrir una cuenta de banco para recibir tu sueldo.
you: Una persona nueva en la ciudad, que hace muchas preguntas.
goal: Explica qué tipo de cuenta quieres y para qué.
goal: Pregunta qué documentos necesitas y cuánto cuesta.
goal: Pregunta por una tarjeta y por la app del banco.
moves: I'd like to open… · I need to… · I'm interested in …-ing · I used to… · Do I have to…? · Is there a fee for…? · I'd prefer to…
swap: Ahora tú trabajas en el banco.
them: Ejecutivo/a de banco: pide pasaporte, comprobante de domicilio y un depósito de $50. La cuenta cuesta $12 al mes, salvo que reciba ahí su sueldo.
twist: Dile que le falta un comprobante de domicilio (*proof of address*). Ella debe explicar que acaba de llegar y preguntar qué otro documento sirve (un contrato de renta, una carta del trabajo).
check: Usa *to* o -ing correctamente después de cada verbo.
check: Usa -ing después de preposiciones (*interested in getting*).
check: Resuelve el problema del comprobante.
""")

U[('a2_2', 6)] = (1014, "30 | Real life + lectura | Diálogo *If it rains, you can…* y role-play en la oficina de turismo, con tu giro (12 min). Lectura *Small changes, big difference* + Ej. 6 y mini debate del medio ambiente.", """
@dialogue "If it rains, you can…"
setting: Valeria está de vacaciones en Vancouver. Pregunta en la oficina de turismo qué puede hacer mañana.
Agent: Hi! How can I help you?
Valeria: Hi! I'd like to do something fun tomorrow, but the forecast isn't very good.
Agent: Well, if it's sunny, you can rent a bike and ride around Stanley Park.
Valeria: And if it rains?
Agent: If it rains, you can visit the aquarium. It's indoors.
Valeria: Great. How do I get there?
Agent: Take the number 19 bus. If you buy a day pass, you'll save money.
Valeria: Will it be very crowded?
Agent: Not if you get there early. When it opens, it's usually quiet.
Valeria: Thanks! I'll go as soon as I have breakfast.
notice: **If it's sunny, you can…** · **If you buy a day pass, you'll save money** (primer condicional) · **Not if you get there early** · **as soon as I have breakfast** (presente, aunque sea futuro).

@roleplay At the tourist information office
situation: Estás un fin de semana en San Francisco, con un presupuesto limitado. Vas a la oficina de turismo para planear el sábado.
you: Una turista que quiere un plan A y un plan B.
goal: Pregunta qué hacer si hace buen tiempo y si llueve.
goal: Pregunta cómo llegar y cómo ahorrar dinero.
goal: Confirma tu plan con *If…, I'll… / When…, I'll…*
moves: What can I do if…? · If it rains, … · If I buy…, will I…? · When I get there, … · As soon as… · I'll… unless…
swap: Ahora tú trabajas en la oficina de turismo.
them: Agente de turismo. Si hace sol: el ferry a Alcatraz ($45) o cruzar el Golden Gate en bici ($35). Si llueve: el museo de ciencias ($40) o un tour de comida en Chinatown ($30).
twist: Dile que para Alcatraz hay que reservar con días de anticipación y que mañana ya está lleno. Ella debe armar un nuevo plan con *If… / Unless…*
check: Usa el primer condicional sin *will* después de *if*.
check: Usa el presente después de *when / as soon as*.
check: Termina con un plan claro: plan A y plan B.
""")

for (f, k), (row, text, real) in U.items():
    (P / f'{f}_{k}.py').write_text(f'LINES = {{{row}: {text!r}}}\nREAL = {real!r}\n', encoding='utf-8')
print(len(U), 'parches A2 escritos')
