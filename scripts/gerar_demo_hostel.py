"""Gera o SQL do cliente de demonstracao "Hostel Demo" (dados ficticios, todos os modulos).

Hostel com 8 quartos: 5 privativos + 3 dormitorios = 24 unidades (5 quartos + 19 camas). Cada unidade
tem um anuncio no channel manager (ch_listings) e cada hospedagem do modulo Hotel tem a reserva
correspondente (ch_bookings), entao Reservas, Hotel, Limpezas, Operacao, Atendimento, Avaliacoes,
Mensagens, IA, Ocorrencias, Inventario e CRM contam a mesma historia.

Uso: python3 scripts/gerar_demo_hostel.py 2026-12-27 > /tmp/demo_hostel.sql
"""
import json, os, random, sys
from datetime import date, datetime, timedelta

random.seed(2701)
HOJE = date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else date.today()
CLI = "dddddddd-0000-4000-8000-0000000a05e1"
INICIO = HOJE - timedelta(days=45)
FIM = HOJE + timedelta(days=35)
FOTOS = json.load(open(os.path.join(os.path.dirname(__file__), "demo_fotos.json")))
SALA, QUARTO, BANHO, COZINHA, Q_SUJO, C_SUJA, B_SUJO, S_SUJA, STUDIO_MAR, VARANDA, BOTAFOGO, LAPA = FOTOS

_ids = {}
def uid(*k):  # ids sequenciais e deterministicos (comprimem bem e sao estaveis entre execucoes)
    key = "|".join(map(str, k))
    if key not in _ids:
        _ids[key] = f"7a2e0000-0000-4000-8000-{len(_ids) + 1:012x}"
    return _ids[key]

class RAW:
    def __init__(self, s): self.s = s

def q(v):
    if v is None: return "null"
    if isinstance(v, RAW): return v.s
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, (int, float)): return str(round(v, 2))
    if isinstance(v, (dict, list)): return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    if isinstance(v, (date, datetime)): return f"'{v.isoformat()}'"
    return "'" + str(v).replace("'", "''") + "'"

out = []
def ins(t, linhas):
    if not linhas: return
    cols = list(linhas[0].keys())
    for i in range(0, len(linhas), 200):
        vals = ",\n".join("(" + ",".join(q(l[c]) for c in cols) + ")" for l in linhas[i:i + 200])
        out.append(f"insert into public.{t} ({','.join(cols)}) values\n{vals}\non conflict do nothing;")

def dt(d, h=12, m=0):
    return datetime.combine(d, datetime.min.time()) + timedelta(hours=h, minutes=m)

out.append(f"""insert into public.ah_clientes (id, nome, email, cidade, plano, tipo, blocos, ativo, observacoes, mensalidade, dia_vencimento)
values ('{CLI}', 'Hostel Demo', 'hostel.demo@anjohost.com.br', 'Rio de Janeiro', 'interno', 'hotel', array['operacao','comercial','gestao','financeiro','ia'], true,
 'Demonstração para hostels e pousadas: 5 quartos privativos e 3 dormitórios (dados fictícios).', 0, 10)
on conflict (id) do update set nome = excluded.nome, tipo = 'hotel', ativo = true;""")

# limpa a demonstracao anterior (ordem respeita as chaves estrangeiras)
for t in ["messages", "conversations", "htl_cafe", "htl_consumos", "htl_governanca", "htl_hospedagens", "htl_leitos", "htl_quartos", "htl_itens", "htl_config",
          "cleaning_media", "cleanings", "maintenance_tickets", "apartment_prices", "apartments", "companies", "vistorias", "acomodacoes", "checkins", "demands",
          "leads", "ocorrencias", "avaliacoes", "msg_envios", "msg_modelos", "ia_respostas", "ia_conhecimento", "ia_agente", "hosp_pagamentos", "op_tarefas",
          "fin_lancamentos", "fin_canais", "ch_reserva_hospedes", "ch_rates", "ch_bookings", "ch_listings", "politicas_cancelamento"]:
    out.append(f"delete from public.{t} where cliente_id = '{CLI}';")

ins("htl_config", [dict(cliente_id=CLI, cafe_inicio="07:00", cafe_fim="10:30", cafe_preco_avulso=25, hora_checkin="14:00", hora_checkout="11:00")])

# ------------------------------------------------------------------ estrutura: quartos, camas e anuncios
POLITICA = uid("politica")
ins("politicas_cancelamento", [dict(id=POLITICA, cliente_id=CLI, nome="Flexível hostel", padrao=True, regras=[{"dias_antes": 2, "reembolso_pct": 100}, {"dias_antes": 0, "reembolso_pct": 0}])])
GUIA = {"endereco": "Rua Paschoal Carlos Magno, 90 — Santa Teresa (fictício)", "wifi_rede": "HostelDemo", "wifi_senha": "mochila2027",
        "chegada": "Recepção 24h. Check-in a partir das 14h; guarde a mochila no bagageiro se chegar antes.",
        "regras": "Silêncio nos dormitórios das 23h às 8h. Cozinha compartilhada aberta das 7h às 23h. Cadeado do armário na recepção.",
        "recomendacoes": "Bondinho a 3 quadras, Escadaria Selarón a 10 minutos a pé, bares do Largo dos Guimarães na esquina."}

QUARTOS = [
    ("101", "privativo", "Térreo", 2, 220, 0, "Quarto duplo 101"), ("102", "privativo", "Térreo", 2, 220, 0, "Quarto duplo 102"),
    ("103 Triplo", "privativo", "Térreo", 3, 290, 0, "Quarto triplo 103"), ("201 Família", "privativo", "1º andar", 4, 340, 0, "Quarto família 201"),
    ("202 Vista", "privativo", "1º andar", 2, 260, 0, "Quarto duplo com vista 202"),
    ("Dorm Misto 8", "dormitorio", "2º andar", 8, 75, 8, "Cama em dormitório misto 8"), ("Dorm Feminino 6", "dormitorio", "2º andar", 6, 80, 6, "Cama em dormitório feminino 6"),
    ("Dorm Misto 5", "dormitorio", "Térreo", 5, 70, 5, "Cama em dormitório misto 5"),
]
quartos, leitos, unidades, listings = [], [], [], []
for i, (nome, tipo, andar, cap, diaria, camas, anuncio) in enumerate(QUARTOS):
    qid = uid("q", nome)
    lq = None
    if tipo == "privativo":
        lq = uid("listing", nome)
        listings.append(dict(id=lq, nome=anuncio, curto=nome, preco=diaria, hosp=cap))
        unidades.append(dict(quarto=qid, leito=None, cap=cap, diaria=diaria, listing=lq, nome=nome, tipo=tipo))
    quartos.append(dict(id=qid, cliente_id=CLI, nome=nome, tipo=tipo, andar=andar, capacidade=cap, diaria=diaria, cafe_incluso=True, ativo=True, ordem=i + 1, listing_id=lq))
    for n in range(camas):
        lid = uid("l", nome, n)
        lado = "baixo" if n % 2 == 0 else "cima"
        cama = f"Cama {n // 2 + 1} ({lado})"
        ll = uid("listing", nome, n)
        listings.append(dict(id=ll, nome=f"{anuncio} · {cama}", curto=f"{nome} · {cama}", preco=diaria, hosp=1))
        leitos.append(dict(id=lid, cliente_id=CLI, quarto_id=qid, nome=cama, ordem=n + 1, ativo=True, listing_id=ll))
        unidades.append(dict(quarto=qid, leito=lid, cap=1, diaria=diaria, listing=ll, nome=f"{nome} · {cama}", tipo=tipo))

ins("ch_listings", [dict(id=l["id"], cliente_id=CLI, name=l["nome"], short_name=l["curto"], base_price=l["preco"], min_stay=1, max_guests=l["hosp"], active=True,
    sort_order=i, proprietario=None, taxa_limpeza=0, custo_limpeza=0, taxa_adm_pct=0, hora_entrada_padrao="14:00", hora_saida_padrao="11:00",
    politica_id=POLITICA, guia=GUIA) for i, l in enumerate(listings)])
ins("htl_quartos", quartos)
ins("htl_leitos", leitos)

ITENS = [("Água mineral 500 ml", "frigobar", 6), ("Refrigerante lata", "frigobar", 8), ("Cerveja long neck", "bar", 14), ("Caipirinha", "bar", 22),
         ("Café da manhã avulso", "cafe", 25), ("Lavanderia (cesto)", "lavanderia", 35), ("Toalha extra", "outros", 10), ("Cadeado para armário", "outros", 15),
         ("Trilha Pedra Bonita (guiada)", "passeio", 140), ("Transfer aeroporto", "passeio", 95)]
itens = [dict(id=uid("i", n), cliente_id=CLI, nome=n, categoria=c, preco=p, ativo=True) for n, c, p in ITENS]
ins("htl_itens", itens)

# ------------------------------------------------------------------ hospedagens (Hotel) + reservas (Reservas)
NOMES = ["Lucas Ferreira", "Emma Schmidt", "Mateo González", "Ana Beatriz Lima", "Tom Walker", "Sofía Martínez", "Julia Costa", "Pierre Martin", "Camila Rocha",
         "Noah Johnson", "Valentina Rossi", "Gabriel Souza", "Hannah Müller", "Diego Herrera", "Mariana Alves", "Liam O'Connor", "Isabela Nunes", "Chloé Dubois",
         "Rafael Pinto", "Olivia Brown", "Martina López", "Pedro Henrique", "Yuki Tanaka", "Laura Gomes", "Jonas Berg", "Beatriz Moreira", "Santiago Ruiz",
         "Fernanda Dias", "Ethan Clark", "Lucía Fernández", "Thiago Barros", "Mia Fischer", "Bruno Carvalho", "Ava Wilson", "Joaquín Silva", "Larissa Teixeira"]
CANAIS = ["booking"] * 5 + ["hostelworld"] * 4 + ["airbnb"] * 2 + ["balcao", "whatsapp", "site", "expedia"]
CANAL_CH = {"balcao": "direto", "whatsapp": "direto", "site": "direto"}  # demais canais seguem o mesmo nome
COMISSAO = {"booking": 15, "hostelworld": 15, "airbnb": 15, "expedia": 18, "decolar": 15, "direto": 0}

def sazonal(d):
    if (d.month == 12 and d.day >= 27) or (d.month == 1 and d.day <= 2): return 1.8
    if d.weekday() in (4, 5): return 1.15
    return 1.0

hosp, bookings, cons, cafe = [], [], [], []
k = 0
for u in unidades:
    d = INICIO - timedelta(days=random.randint(0, 3))
    while d < FIM:
        if random.random() < 0.22:  # noites vagas
            d += timedelta(days=random.randint(1, 2)); continue
        n = random.choice([1, 2, 2, 3, 3, 4, 5, 7]) if u["leito"] else random.choice([2, 3, 3, 4, 5])
        e, s = d, d + timedelta(days=n)
        if s > FIM + timedelta(days=5): break
        k += 1
        nome = random.choice(NOMES)
        cancelada = e > HOJE - timedelta(days=30) and random.random() < 0.04
        if cancelada: st = "cancelada"
        elif s < HOJE: st = "finalizada"
        elif s == HOJE: st = random.choice(["hospedado", "hospedado", "finalizada"])  # saidas pendentes hoje
        elif e < HOJE: st = "hospedado"
        elif e == HOJE: st = random.choice(["hospedado", "reservada", "reservada"])
        else: st = "reservada"
        pessoas = 1 if u["leito"] else random.randint(1, u["cap"])
        cafe_inc = random.random() > 0.12
        canal = random.choice(CANAIS)
        diaria = round(u["diaria"] * sum(sazonal(e + timedelta(days=i)) for i in range(n)) / n)
        hid, bid = uid("h", k), uid("b", k)
        pago = st == "finalizada"
        forma = (random.choice(["Pix", "Cartão de crédito"]) if canal in ("balcao", "whatsapp", "site") else "Pago no canal") if pago else None
        tel = f"+55 21 9{random.randint(1000, 9999)}-{random.randint(1000, 9999)}" if canal in ("whatsapp", "balcao", "site") else None
        obs = random.choice([None, None, None, "Chega tarde, depois das 22h", "Aniversário!", "Pediu cama de baixo", "Vegetariano no café"])
        hosp.append(dict(id=hid, cliente_id=CLI, booking_id=bid, quarto_id=u["quarto"], leito_id=u["leito"], hospede=nome, documento=None, telefone=tel, email=None,
                         pessoas=pessoas, entrada=e, saida=s, canal=canal, status=st, cafe_incluso=cafe_inc, diaria=diaria, observacoes=obs, pago=pago, forma_pagamento=forma,
                         checkin_em=dt(e, 15, random.randint(0, 59)) if st in ("hospedado", "finalizada") else None,
                         checkout_em=dt(s, 10, random.randint(0, 59)) if st == "finalizada" else None))
        ch = CANAL_CH.get(canal, canal)
        total = round(diaria * n, 2)
        bookings.append(dict(id=bid, k=k, u=u, nome=nome, hosp=pessoas, canal=ch, canal_hotel=canal, ci=e, co=s, noites=n, total=total, tel=tel,
                             status="cancelada" if cancelada else "confirmada", st=st,
                             pago=0 if cancelada else (total if (pago or ch != "direto") else round(total * 0.3, 2)),
                             codigo=(f"HM{200000 + k * 37}" if ch == "airbnb" else f"{4200000000 + k * 911}" if ch == "booking" else f"HW-{880000 + k * 13}" if ch == "hostelworld" else None)))
        if st in ("finalizada", "hospedado"):
            for _ in range(random.choice([0, 0, 1, 2, 3])):
                it = random.choice(itens)
                qtd = random.choice([1, 1, 2]) if it["categoria"] in ("frigobar", "bar") else 1
                ult = min(s, HOJE) - timedelta(days=1) if min(s, HOJE) > e else e
                dia = e + timedelta(days=random.randint(0, max(0, (ult - e).days)))
                quando = f"{dia.isoformat()} {random.randint(10, 23):02d}:{random.randint(0, 59):02d}:00-03"
                cons.append(dict(id=uid("c", k, len(cons)), cliente_id=CLI, hospedagem_id=hid, item_id=it["id"], descricao=it["nome"], categoria=it["categoria"],
                                 quantidade=qtd, valor_unit=it["preco"], created_at=quando))
            if e < HOJE <= s and random.random() < 0.55:
                cafe.append(dict(id=uid("cf", k), cliente_id=CLI, hospedagem_id=hid, data=HOJE, pessoas=pessoas, avulso=not cafe_inc))
        d = s + timedelta(days=random.choice([0, 0, 1]))

ins("ch_bookings", [dict(id=b["id"], cliente_id=CLI, listing_id=b["u"]["listing"], guest_name=b["nome"], guests=b["hosp"], phone=b["tel"],
    email=None, channel=b["canal"], check_in=b["ci"], check_out=b["co"], total=b["total"], status=b["status"], notes=None, valor_pago=b["pago"],
    hora_entrada=random.choice([None, None, "16:00", "21:00", "23:30"]), hora_saida=None, ota_code=b["codigo"],
    created_at=dt(b["ci"] - timedelta(days=random.randint(1, 40)), random.randint(8, 22))) for b in bookings])
ins("htl_hospedagens", hosp)
ins("htl_consumos", cons)
ins("htl_cafe", cafe)

# reservas novas dos canais que ainda nao estao no mapa: o mapa importa sozinho ao abrir (mostra a integracao)
novas = []
for j, (idx, nome, canal, ini, noites, hospedes) in enumerate([(4, "Charlotte Evans", "booking", 46, 4, 2), (3, "Família Kowalski", "expedia", 47, 5, 4),
                                                             (5, "Max Hoffmann", "hostelworld", 46, 3, 1), (13, "Sarah Kim", "hostelworld", 47, 4, 1),
                                                             (6, "Inés Navarro", "booking", 49, 4, 1), (0, "Rodrigo Azevedo", "airbnb", 50, 3, 2)]):
    u = unidades[idx]
    novas.append(dict(id=uid("nova", j), cliente_id=CLI, listing_id=u["listing"], guest_name=nome, guests=hospedes, phone=None, email=None, channel=canal,
        check_in=HOJE + timedelta(days=ini), check_out=HOJE + timedelta(days=ini + noites), total=round(u["diaria"] * noites, 2), status="confirmada", notes=None,
        valor_pago=round(u["diaria"] * noites, 2), hora_entrada=None, hora_saida=None, ota_code=None, created_at=dt(HOJE, 9, 10 + j)))
ins("ch_bookings", novas)

# tarifas especiais de Reveillon no calendario
ins("ch_rates", [dict(cliente_id=CLI, listing_id=l["id"], date=date(2026, 12, 28) + timedelta(days=i), price=round(l["preco"] * 1.8), min_stay=3, closed=False)
                 for l in listings for i in range(5)])
ins("fin_canais", [dict(id=uid("canal", c), cliente_id=CLI, canal=c, comissao_pct=p) for c, p in COMISSAO.items()])

# pagamentos das reservas diretas (sinal + saldo)
ins("hosp_pagamentos", [dict(id=uid("pag", b["id"], j), cliente_id=CLI, booking_id=b["id"], data=b["ci"] - timedelta(days=dd), valor=round(v, 2), forma=f, observacao=o)
    for b in bookings if b["canal"] == "direto" and b["status"] != "cancelada"
    for j, (dd, v, f, o) in enumerate([(7, b["total"] * 0.3, "pix", "Sinal 30%")] + ([(0, b["total"] * 0.7, "cartao", "Saldo no check-in")] if b["st"] in ("hospedado", "finalizada") else []))])

# despesas do hostel
lanc = []
mes = date(INICIO.year, INICIO.month, 1)
while mes <= date(HOJE.year, HOJE.month, 1):
    for cat, val in [("Aluguel do imóvel", 9800), ("Energia", 2150 + random.randint(-200, 300)), ("Água", 780 + random.randint(-60, 90)), ("Internet", 260),
                     ("Lavanderia (enxoval)", 1900 + random.randint(-150, 250)), ("Insumos do café da manhã", 3100 + random.randint(-250, 300)),
                     ("Equipe (recepção e governança)", 12400), ("Produtos de limpeza", 620)]:
        lanc.append(dict(id=uid("lanc", mes, cat), cliente_id=CLI, listing_id=None, data=mes + timedelta(days=9), tipo="despesa", categoria=cat,
                         descricao=f"{cat} {mes.strftime('%m/%Y')}", valor=round(val, 2), quem_paga="gestora"))
    mes = (mes + timedelta(days=32)).replace(day=1)
ins("fin_lancamentos", lanc)

# ------------------------------------------------------------------ governanca de hoje
STATUS = ["limpo", "limpando", "inspecionado", "sujo"]
ins("htl_governanca", [dict(id=uid("g", qq["nome"]), cliente_id=CLI, quarto_id=qq["id"], data=HOJE, tipo="arrumacao", status=STATUS[i % 4],
    responsavel=random.choice(["Rosana", "Jéssica", "Marcos"])) for i, qq in enumerate(quartos[:5]) if i % 2 == 0])

# ------------------------------------------------------------------ tarefas, avaliacoes, mensagens, IA, ocorrencias
out.append(f"update public.op_tarefas set status = 'concluida' where cliente_id = '{CLI}' and tipo = 'limpeza' and automatica and data < '{HOJE}' and status = 'pendente';")
out.append(f"update public.op_tarefas set status = 'em_andamento' where cliente_id = '{CLI}' and tipo = 'limpeza' and automatica and data = '{HOJE}' and status = 'pendente';")
unidade = {u["nome"]: u for u in unidades}
ins("op_tarefas", [dict(id=uid("tarefa", i), cliente_id=CLI, listing_id=unidade[k_]["listing"], booking_id=None, tipo=tp, titulo=t, data=HOJE + timedelta(days=dd),
    inicio_apos=None, terminar_ate=None, proxima_entrada=None, status=st, automatica=False, observacao="Criada na demonstração")
    for i, (k_, tp, t, dd, st) in enumerate([("202 Vista", "manutencao", "Ar-condicionado pingando", 1, "pendente"),
                                             ("Dorm Misto 8 · Cama 1 (baixo)", "manutencao", "Trocar lâmpada de leitura da cama 1", 0, "em_andamento"),
                                             ("101", "vistoria", "Vistoria mensal do quarto", 4, "pendente"),
                                             ("Dorm Feminino 6 · Cama 1 (baixo)", "manutencao", "Fechadura do armário travando", -2, "concluida")])])

COMENT = {5: ["Melhor hostel que já fiquei no Rio! Equipe incrível e café da manhã caprichado.", "Camas confortáveis, cortina na cama e armário grande. Voltaria com certeza.",
              "Localização perfeita em Santa Teresa, ambiente muito acolhedor.", "Quarto privativo impecável e recepção super atenciosa."],
          4: ["Ótimo custo-benefício, só o banheiro do dormitório ficou cheio de manhã.", "Muito bom, mas o barulho do bar da esquina chega no quarto 102."],
          3: ["Localização boa, mas o ar-condicionado do dormitório oscilou à noite."]}
avs = []
for b in bookings:
    if b["co"] > HOJE or b["status"] == "cancelada" or b["canal"] not in ("airbnb", "booking", "hostelworld") or random.random() > 0.45:
        continue
    n5 = random.choices([5, 4, 3], [72, 23, 5])[0]
    esc = 5 if b["canal"] == "airbnb" else 10
    nota = n5 if esc == 5 else {5: random.choice([9.4, 9.8, 10.0]), 4: random.choice([8.2, 8.7]), 3: 7.0}[n5]
    respondida = b["co"] < HOJE - timedelta(days=5) or random.random() < 0.3
    avs.append(dict(id=uid("av", b["id"]), cliente_id=CLI, listing_id=b["u"]["listing"], booking_id=b["id"], canal=b["canal"], hospede=b["nome"], nota=nota, escala=esc,
        comentario=random.choice(COMENT[n5]), resposta=(f"Obrigado, {b['nome'].split()[0]}! Foi ótimo receber você no hostel. Volte sempre!" if respondida else None),
        respondida_em=(dt(b["co"] + timedelta(days=2), 10) if respondida else None), data=b["co"] + timedelta(days=random.randint(1, 4))))
ins("avaliacoes", avs)

MODELOS = [("confirmacao", 0, "09:00", "Confirmação da reserva", "Olá, {primeiro_nome}! Sua reserva no Hostel Demo está confirmada de {entrada} a {saida}. Para agilizar o check-in, preencha a ficha: {link_ficha}"),
           ("antes_entrada", -1, "10:00", "Véspera da chegada", "Oi, {primeiro_nome}! Amanhã é dia de chegar. Check-in a partir das {hora_entrada}, recepção 24h. Guia do hostel: {link_guia}"),
           ("dia_entrada", 0, "12:00", "Dia da entrada", "Bem-vindo(a)! Café da manhã das 7h às 10h30, cadeado do armário na recepção. Qualquer coisa, chama a gente."),
           ("dia_saida", 0, "08:00", "Dia da saída", "Bom dia! O check-out é até {hora_saida}. Pode deixar a mochila no bagageiro. Obrigado pela estadia!")]
ins("msg_modelos", [dict(id=uid("modelo", g), cliente_id=CLI, nome=n, gatilho=g, dias=dd, hora=h, texto=t, ativo=True, ordem=i) for i, (g, dd, h, n, t) in enumerate(MODELOS)])
envios = []
for b in bookings:
    if b["status"] == "cancelada" or b["ci"] > HOJE + timedelta(days=1) or b["co"] < HOJE - timedelta(days=15):
        continue
    for g, dd, h, n, t in MODELOS:
        alvo = b["co"] if g == "dia_saida" else (b["ci"] + timedelta(days=dd) if g != "confirmacao" else b["ci"] - timedelta(days=7))
        if alvo <= HOJE:
            envios.append(dict(id=uid("envio", b["id"], g), cliente_id=CLI, modelo_id=uid("modelo", g), booking_id=b["id"], status="enviada", enviada_em=dt(max(alvo, INICIO), int(h[:2]) + 3)))
ins("msg_envios", envios)

ins("ia_agente", [dict(id=uid("agente"), cliente_id=CLI, nome="Anjo", tom="descontraido", assinatura="Equipe Hostel Demo",
    instrucoes="Responda no idioma do hóspede. Sempre lembre do horário do café e do cadeado do armário.", liberar_acesso_no_dia=True)])
ins("ia_conhecimento", [dict(id=uid("kb", i), cliente_id=CLI, listing_id=None, pergunta=p, resposta=a, ativo=True) for i, (p, a) in enumerate([
    ("Tem armário com cadeado?", "Sim, cada cama tem armário. O cadeado custa R$ 15 na recepção ou você pode trazer o seu."),
    ("Toalha está inclusa?", "Nos quartos privativos sim. Nos dormitórios a toalha é alugada por R$ 10."),
    ("Que horas é o café da manhã?", "Das 7h às 10h30, incluso na maioria das reservas. Avulso custa R$ 25."),
    ("Posso chegar antes do check-in?", "Pode! O check-in é a partir das 14h, mas guardamos sua mochila no bagageiro e você já usa a área comum."),
    ("Tem cozinha?", "Temos cozinha compartilhada aberta das 7h às 23h, com geladeira identificada por cama."),
    ("O dormitório feminino é só para mulheres?", "Sim, o Dorm Feminino 6 é exclusivo para mulheres; os outros são mistos.")])])
ins("ia_respostas", [dict(id=uid("iar", i), cliente_id=CLI, booking_id=b["id"], listing_id=b["u"]["listing"], mensagem=m, sugestoes=s, observacao=None, urgencia=urg,
    sentimento=sent, assunto=ass, escolhida=0, avaliacao="boa", created_at=dt(HOJE - timedelta(days=i), 11 + i)) for i, (b, m, s, urg, sent, ass) in enumerate([
    (bookings[3], "Hi! Can I leave my backpack before check-in? I arrive at 9am.", ["Hi! Of course, you can leave your backpack at the reception from 9am and enjoy the common area. Check-in is from 2pm. See you soon!"], "nenhuma", "positivo", "Chegada antecipada"),
    (bookings[10], "O ar do quarto 202 está pingando no chão.", ["Que chato, desculpe! Já acionei a manutenção, alguém passa no 202 em até 30 minutos. Enquanto isso, quer que a gente coloque uma toalha?"], "alta", "negativo", "Manutenção"),
    (bookings[20], "¿El desayuno está incluido?", ["¡Hola! Sí, el desayuno está incluido en tu reserva, de 7h a 10h30 en el salón de la planta baja."], "nenhuma", "neutro", "Café da manhã")])])

def plano(resumo, grav, passos, prazos, provas, msgs, alerta):
    return {"resumo": resumo, "gravidade": grav, "passos": passos, "prazos": [{"acao": a, "prazo": p} for a, p in prazos], "provas": provas,
            "mensagens": [{"para": d, "texto": t} for d, t in msgs], "alerta": alerta}
passadas = [b for b in bookings if b["co"] < HOJE - timedelta(days=3) and b["status"] != "cancelada"]
b1 = next(b for b in passadas if b["canal"] == "hostelworld")
b2 = next(b for b in passadas if b["canal"] == "booking" and b["u"]["leito"])
b3 = next(b for b in passadas if b["canal"] == "airbnb")
ins("ocorrencias", [
    dict(id=uid("oc", 1), cliente_id=CLI, booking_id=b1["id"], listing_id=b1["u"]["listing"], tipo="dano", canal="hostelworld",
         descricao="Hóspede quebrou o espelho do armário do dormitório. Temos fotos da vistoria anterior.",
         plano=plano("Dano pequeno no dormitório, com fotos de antes.", "baixa", ["Fotografar o espelho com data visível", "Separar a foto da vistoria anterior", "Pedir o valor do reparo e cobrar pela plataforma"],
                     [("Abrir o pedido na plataforma", "até 7 dias após o check-out")], ["Fotos de antes e depois", "Orçamento do vidraceiro"],
                     [("hospede", f"Olá, {b1['nome'].split()[0]}! Na arrumação encontramos o espelho do armário quebrado. Vamos registrar pela plataforma com as fotos. Se quiser comentar, estamos à disposição.")],
                     "Não cobre por fora da plataforma."), status="andamento", notas="Orçamento pedido.", created_at=dt(b1["co"], 15)),
    dict(id=uid("oc", 2), cliente_id=CLI, booking_id=b2["id"], listing_id=b2["u"]["listing"], tipo="checkout", canal="booking",
         descricao="Hóspede dormindo na cama às 12h e a próxima entrada da cama é às 14h.",
         plano=plano("Atraso de check-out em cama de dormitório.", "media", ["Acordar com educação e combinar saída", "Oferecer bagageiro e área comum", "Avisar a governança"],
                     [("Liberar a cama", "até 12h30")], [], [("hospede", "Bom dia! O check-out era às 11h e temos outro hóspede chegando nessa cama. Pode liberar até 12h30? Guardamos sua mochila.")], ""),
         status="resolvida", notas="Saiu às 12h20 e ficou na área comum.", created_at=dt(b2["co"], 12)),
    dict(id=uid("oc", 3), cliente_id=CLI, booking_id=b3["id"], listing_id=b3["u"]["listing"], tipo="avaliacao", canal="airbnb",
         descricao="Avaliação 3 estrelas reclamando do barulho do bar da esquina.",
         plano=plano("Avaliação sobre barulho externo.", "baixa", ["Responder com educação e citar os protetores de ouvido grátis", "Avisar no anúncio sobre a vida noturna do bairro"], [], [],
                     [("plataforma", "Obrigado pelo retorno! Santa Teresa tem vida noturna animada; deixamos protetores de ouvido grátis na recepção e indicamos os quartos dos fundos para quem prefere silêncio.")], ""),
         status="resolvida", notas=None, created_at=dt(b3["co"] + timedelta(days=2), 10)),
])

# ------------------------------------------------------------------ Limpezas (quartos como unidades de limpeza)
EMP = uid("company")
ins("companies", [dict(id=EMP, cliente_id=CLI, name="Hostel Demo — Governança", contact_name="Rosana", email="governanca@exemplo.com", phone="+55 21 90000-0002", is_anjohost_cleaning_client=False)])
apto = {qq["id"]: uid("apto", qq["nome"]) for qq in quartos}
ins("apartments", [dict(id=apto[qq["id"]], cliente_id=CLI, name=qq["nome"], company_id=EMP, address="Rua Paschoal Carlos Magno, 90 (fictício)", neighborhood="Santa Teresa",
    size="studio" if qq["tipo"] == "privativo" else "3q", bedrooms=1, bathrooms=1, access_info="Chave mestra na recepção.", wifi="HostelDemo", notes=f"{qq['andar']} · {qq['tipo']}",
    photo_path=QUARTO if qq["tipo"] == "privativo" else SALA, with_laundry=True) for qq in quartos])
ins("apartment_prices", [dict(apartment_id=apto[qq["id"]], price=45 if qq["tipo"] == "privativo" else 90, cliente_id=CLI) for qq in quartos])
EQUIPE = ["Rosana", "Jéssica", "Marcos"]
CHECK = [{"label": l, "done": True} for l in ["Camas feitas com lençol novo", "Banheiro higienizado", "Lixo retirado", "Armários vazios e abertos", "Chão aspirado", "Fotos antes e depois"]]
limps, midias = [], []
saidas = {}
for b in bookings:
    if b["status"] == "cancelada" or b["co"] > HOJE + timedelta(days=14):
        continue
    saidas.setdefault((b["u"]["quarto"], b["co"]), []).append(b)
for (qid, dia), bs in sorted(saidas.items(), key=lambda x: x[0][1]):
    qq = next(x for x in quartos if x["id"] == qid)
    cid = uid("cleaning", qid, dia)
    feita = dia < HOJE
    limps.append(dict(id=cid, cliente_id=CLI, apartment_id=apto[qid], scheduled_date=dia, scheduled_time="11:00",
        status="concluida" if feita else ("em_andamento" if dia == HOJE else "agendada"),
        cleaning_type="Saída" if qq["tipo"] == "privativo" else f"Troca de {len(bs)} cama(s)", price=0, cleaner_pay=45 if qq["tipo"] == "privativo" else 15 * len(bs),
        checklist=CHECK if feita else [dict(x, done=False) for x in CHECK], notes=f"Equipe: {random.choice(EQUIPE)}" + (" — tudo em ordem." if feita else ""),
        completed_at=dt(dia, 13, random.randint(0, 50)) if feita else None, source="demo", extras={}))
    if feita and dia >= HOJE - timedelta(days=10):
        for j, (fase, url) in enumerate([("antes", Q_SUJO), ("antes", B_SUJO), ("depois", QUARTO), ("depois", BANHO)]):
            midias.append(dict(id=uid("media", cid, j), cliente_id=CLI, cleaning_id=cid, media_type="photo", path=url, phase=fase, created_at=dt(dia, 11 + (j // 2) * 2, j * 5)))
ins("cleanings", limps)
ins("cleaning_media", midias)
ins("maintenance_tickets", [dict(id=uid("mt", i), cliente_id=CLI, apartment_id=apto[uid("q", qn)], title=t, description=d, priority=p, status=s, due_date=HOJE + timedelta(days=dd),
    resolution=res, completed_at=(dt(HOJE - timedelta(days=1), 16) if s == "concluido" else None)) for i, (qn, t, d, p, s, dd, res) in enumerate([
    ("202 Vista", "Ar-condicionado pingando", "Governança viu água no piso.", "alta", "aberto", 1, None),
    ("Dorm Misto 8", "Lâmpada de leitura da cama 1", "Hóspede avisou na recepção.", "media", "em_andamento", 0, None),
    ("Dorm Feminino 6", "Fechadura do armário travando", "", "baixa", "concluido", -1, "Fechadura lubrificada e ajustada.")])])

# ------------------------------------------------------------------ Operacao: check-ins do dia e demandas
NOME_CANAL = {"airbnb": "Airbnb", "booking": "Booking", "direto": "Direto", "expedia": "Expedia", "hostelworld": "Hostelworld", "decolar": "Decolar"}
chk = []
for b in bookings:
    if b["status"] == "cancelada" or not (HOJE - timedelta(days=10) <= b["ci"] <= HOJE + timedelta(days=10)):
        continue
    passado, hoje = b["ci"] < HOJE, b["ci"] == HOJE
    chk.append(dict(id=uid("checkin", b["id"]), cliente_id=CLI, external_id=b["id"], property=b["u"]["nome"], listing_id=b["u"]["listing"], guest_name=b["nome"],
        guest_phone=b["tel"], guests_count=b["hosp"], channel=NOME_CANAL.get(b["canal"], "Outro"), source="demo", confirmation_code=b["codigo"],
        checkin_at=dt(b["ci"], 17), checkout_at=dt(b["co"], 14), guest_arrival_time=random.choice(["14:00", "16:30", "19:00", "23:00"]),
        status="realizado" if passado else "previsto", docs_requested=passado or hoje or b["ci"] <= HOJE + timedelta(days=2), docs_sent=passado or (hoje and random.random() < 0.6),
        code_sent=passado or hoje, code_received=passado, cleaning_done=passado or hoje, in_person=True, notes=""))
ins("checkins", chk)
ins("demands", [dict(id=uid("dem", i), cliente_id=CLI, title=t, description=d, category=c, priority=p, status=s, property=pn, listing_id=unidade[pn]["listing"],
    guest_name=g, shift="night" if noite else "day", access_mode=a, result=res, created_at=dt(HOJE - timedelta(days=dd), 22 if noite else 10)) for i, (pn, t, d, c, p, s, g, a, res, dd, noite) in enumerate([
    ("Dorm Misto 8 · Cama 3 (baixo)", "Barulho no dormitório após as 23h", "Grupo conversando alto; hóspede reclamou.", "atendimento", "media", "finalizada", "Hannah Müller", "com_hospede", "Grupo levado para a área comum.", 0, True),
    ("202 Vista", "Ar-condicionado pingando", "Hóspede pediu conserto ainda hoje.", "manutencao", "alta", "em_andamento", "Tom Walker", "hora_marcada", None, 0, False),
    ("101", "Pedido de toalhas extras", "2 toalhas de banho.", "atendimento", "baixa", "finalizada", "Julia Costa", "com_hospede", "Entregues na recepção.", 1, False),
    ("Dorm Feminino 6 · Cama 2 (cima)", "Esqueceu o cadeado no armário", "Hóspede já saiu; pedir envio?", "utilidades", "baixa", "aberta", "Mia Fischer", "sem_hospede", None, 2, False),
    ("103 Triplo", "Chegada às 3h da manhã", "Deixar chave com o vigia noturno.", "atendimento", "media", "pendente", "Santiago Ruiz", "entrada_autorizada", None, 0, True)])])

# ------------------------------------------------------------------ Inventario
ins("acomodacoes", [dict(id=uid("acom", qq["nome"]), cliente_id=CLI, nome=qq["nome"], apelido=qq["nome"], bairro="Santa Teresa", endereco="Rua Paschoal Carlos Magno, 90 (fictício)",
    predio="Hostel Demo", portaria="Recepção 24h", wifi="HostelDemo / mochila2027", guests=str(qq["capacidade"]),
    tipo_cama=("Casal queen" if qq["capacidade"] == 2 else "Casal + solteiro" if qq["capacidade"] == 3 else "Casal + beliche") if qq["tipo"] == "privativo" else f"{qq['capacidade']} camas em beliche com cortina",
    in_out="14h / 11h", proprietario="Hostel Demo", proprietario_telefone="+55 21 90000-0002",
    fotos=RAW("array[" + ",".join(q(u) for u in ([QUARTO, BANHO] if qq["tipo"] == "privativo" else [SALA, BANHO])) + "]::text[]"),
    fotos_comodos={"quarto": [QUARTO if qq["tipo"] == "privativo" else SALA], "banheiro": [BANHO]}, infos=f"{qq['andar']}. Dados fictícios.", ordem=qq["ordem"]) for qq in quartos])
ins("vistorias", [dict(id=uid("vist", qq["nome"], n), cliente_id=CLI, acomodacao_id=uid("acom", qq["nome"]), tipo=t, categoria="Rotina", data=HOJE - timedelta(days=dd), hora="10:00",
    equipe=random.choice(EQUIPE), supervisor="Recepção", finalizada=True, finalizada_em=(HOJE - timedelta(days=dd)).isoformat(),
    resultado="Aprovada" if n else "Aprovada com ressalvas", observacoes=("Tudo em ordem." if n else "Trocar 1 colchão de beliche."),
    itens={"quarto": "ok", "banheiro": "ok", "armarios": "ok" if n else "atenção"}, avarias={} if n else {"armarios": "Porta desalinhada"})
    for qq in quartos for n, (t, dd) in enumerate([("Entrada", 90), ("Periódica", 12)])])

# ------------------------------------------------------------------ CRM: grupos e parcerias
ins("leads", [dict(id=uid("lead", i), cliente_id=CLI, proprietario=p, celular=f"+55 21 90000-3{i:03d}", email=None, bairro=b, endereco_completo=None, etapa=e,
    tipo="captacao_temporada", origem=o, observacoes=obs, motivo_perda=("Fechou com outro hostel" if e == "perdido" else None), created_at=dt(HOJE - timedelta(days=dd), 11))
    for i, (p, b, e, o, obs, dd) in enumerate([
    ("Escola Municipal (excursão)", "Niterói", "negociacao", "Site", "Grupo de 22 alunos + 3 professores, 2 noites em março. Pediu tarifa de grupo com café.", 3),
    ("Agência Rio Trilhas", "Centro", "em_contato", "Instagram", "Parceria: trilha da Pedra Bonita com desconto para hóspedes.", 6),
    ("Coral Vozes do Sul", "Porto Alegre", "novo", "WhatsApp", "18 pessoas para o Carnaval, quer os dois dormitórios mistos.", 1),
    ("Festival de Jazz de Santa Teresa", "Santa Teresa", "concluido", "Indicação", "Hospedagem dos músicos fechada para fevereiro.", 18),
    ("Intercâmbio Global", "Botafogo", "perdido", "Site", "", 30)])])

# ------------------------------------------------------------------ Atendimento: conversas com os hospedes
convs, msgs = [], []
CONVERSAS = [
    ("booking", bookings[30], "aberta", 1, [("in", "Hi! Is it possible to check in early? My flight lands at 7am."),
                                            ("out", "Hi! Check-in is from 2pm, but you can drop your backpack at reception any time and use the kitchen and common area. Breakfast is served until 10:30!"),
                                            ("in", "Perfect, see you tomorrow morning!")]),
    ("pms_outros", bookings[45], "aberta", 2, [("in", "Hola! Reservé por Hostelworld una cama en el dormitorio femenino. ¿Hay lockers?"),
                                               ("out", "¡Hola! Sí, cada cama tiene su locker. El candado cuesta R$ 15 en recepción, o puedes traer el tuyo."),
                                               ("in", "¿Y toallas? ¿Están incluidas?")]),
    ("airbnb", bookings[60], "aberta", 0, [("in", "Oi! Vocês aceitam pet no quarto 202?"),
                                           ("out", "Oi! Infelizmente não aceitamos pets no hostel. Se quiser, indico uma pousada pet friendly aqui perto em Santa Teresa."),
                                           ("in", "Ah, entendi. Obrigada mesmo assim!")]),
    ("whatsapp_hospede", bookings[75], "aberta", 1, [("in", "Boa noite! Estou no quarto 202 e o ar está pingando no chão."),
                                                     ("out", "Boa noite! Que chato, desculpe. Já acionei a manutenção e alguém sobe em até 30 minutos. Quer que a gente deixe uma toalha agora?"),
                                                     ("in", "Pode sim, obrigado!")]),
    ("booking", bookings[90], "resolvida", 0, [("in", "Can I extend my stay for 2 more nights in the dorm?"),
                                               ("out", "Hi! Yes, bed 3 in the 8-bed mixed dorm is free on those nights. I've extended your booking; you can pay at reception."),
                                               ("in", "Amazing, thank you!")]),
    ("whatsapp_hospede", bookings[105], "resolvida", 0, [("in", "Oi! Vocês fazem transfer do aeroporto?"),
                                                         ("out", "Fazemos sim! Do Galeão até o hostel sai R$ 95 por pessoa. Me passa o número do voo e o horário que eu agendo."),
                                                         ("in", "LA3456, chega 18h20 de sexta."), ("out", "Agendado! O motorista te espera no desembarque com uma placa do Hostel Demo.")]),
    ("pms_outros", bookings[120], "aberta", 1, [("in", "Hey! Is there a bar at the hostel?"),
                                                ("out", "Hey! We have a small bar on the terrace from 6pm to midnight, caipirinha happy hour from 6 to 8pm!"),
                                                ("in", "Sounds great. Do you organize any tours?")]),
    ("airbnb", bookings[135], "resolvida", 0, [("in", "Chegamos! O quarto família é lindo, obrigado pela recepção."),
                                               ("out", "Que bom que gostaram! Qualquer coisa é só chamar. O café é das 7h às 10h30 no térreo.")]),
]
CANAL_CONV = {"booking": "booking", "airbnb": "airbnb", "pms_outros": "hostelworld", "whatsapp_hospede": "direto"}
usadas = set()
def reserva_para(canal, aberta):
    """Reserva coerente com a conversa: mesmo canal e datas proximas de hoje."""
    ok = lambda b: b["canal"] == CANAL_CONV[canal] and b["status"] != "cancelada" and b["id"] not in usadas and (
        HOJE - timedelta(days=1) <= b["ci"] <= HOJE + timedelta(days=4) if aberta else HOJE - timedelta(days=6) <= b["co"] <= HOJE)
    b = next((x for x in bookings if ok(x)), None) or next(x for x in bookings if x["id"] not in usadas and x["status"] != "cancelada")
    usadas.add(b["id"])
    return b
CONVERSAS = [(c, reserva_para(c, st == "aberta"), st, un, th) for c, _b, st, un, th in CONVERSAS]
for i, (canal, b, status, unread, thread) in enumerate(CONVERSAS):
    cid = uid("conv", i)
    inicio = dt(HOJE - timedelta(days=(0 if status == "aberta" else i % 4 + 1)), 9 + i)
    linhas = []
    for j, (direcao, texto) in enumerate(thread):
        quando = inicio + timedelta(minutes=7 * j + (3 if direcao == "out" else 0))
        linhas.append(dict(id=uid("msg", i, j), cliente_id=CLI, conversation_id=cid, body=texto, direction=direcao, sender_name=b["nome"] if direcao == "in" else "Recepção Hostel Demo",
                           sent_by=None, sent_via="pms" if direcao == "in" else "app", status="read" if direcao == "out" else None, created_at=quando))
    ult = linhas[-1]
    ult_in = max(l["created_at"] for l in linhas if l["direction"] == "in")
    convs.append(dict(id=cid, cliente_id=CLI, external_id=f"hostel-demo:{i}", channel=canal, source="demo", contact_name=b["nome"], contact_phone=b["tel"], contact_email=None,
        listing_name=b["u"]["nome"], reservation_code=b["codigo"], check_in=b["ci"], check_out=b["co"], assigned_to=None, assigned_at=None, status=status, unread_count=unread,
        is_group=False, last_message_preview=ult["body"][:120], last_message_direction=ult["direction"], last_message_at=ult["created_at"], last_inbound_at=ult_in,
        created_at=inicio, updated_at=ult["created_at"]))
    msgs += linhas
ins("conversations", convs)
ins("messages", msgs)

print("begin;\n" + "\n".join(out) + "\ncommit;")
print(f"select (select count(*) from public.htl_hospedagens where cliente_id='{CLI}') hospedagens, (select count(*) from public.ch_bookings where cliente_id='{CLI}') reservas,"
      f" (select count(*) from public.cleanings where cliente_id='{CLI}') limpezas, (select count(*) from public.conversations where cliente_id='{CLI}') conversas;")
print(f"-- {len(listings)} anuncios, {len(hosp)} hospedagens, {len(cons)} consumos, {len(limps)} limpezas, {len(avs)} avaliacoes, {len(envios)} mensagens, {len(chk)} check-ins", file=sys.stderr)
