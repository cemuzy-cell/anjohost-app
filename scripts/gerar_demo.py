"""Gera o SQL do cliente de demonstracao "Anjo Host Demo" (dados ficticios, todos os modulos)."""
import json, random, uuid
from datetime import date, datetime, timedelta

random.seed(2027)
CLI = "dddddddd-0000-4000-8000-00000000d3e0"
NS = uuid.UUID("6f1d2c3b-0000-4000-8000-000000000000")
HOJE = date(2026, 12, 21)
INICIO = date(2026, 6, 1)
FIM = date(2027, 2, 28)
F = json.load(open("/tmp/fotos.json"))
SALA, QUARTO, BANHO, COZINHA, Q_SUJO, C_SUJA, B_SUJO, S_SUJA, STUDIO_MAR, VARANDA, BOTAFOGO, LAPA = F
MASTER = "(select user_id from public.user_roles where role = 'master' order by user_id limit 1)"

def uid(*k):
    return str(uuid.uuid5(NS, "|".join(map(str, k))))

def q(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(round(v, 2)) if isinstance(v, float) else str(v)
    if isinstance(v, (dict, list)):
        return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    if isinstance(v, (date, datetime)):
        return f"'{v.isoformat()}'"
    if isinstance(v, RAW):
        return v.s
    return "'" + str(v).replace("'", "''") + "'"

class RAW:
    def __init__(self, s): self.s = s

out = []
def ins(tabela, linhas, conflito="do nothing"):
    if not linhas:
        return
    cols = list(linhas[0].keys())
    for i in range(0, len(linhas), 200):
        vals = ",\n".join("(" + ",".join(q(l[c]) for c in cols) + ")" for l in linhas[i:i + 200])
        out.append(f"insert into public.{tabela} ({','.join(cols)}) values\n{vals}\non conflict {conflito};")

# ---------------------------------------------------------------- imoveis
IMOVEIS = [
    dict(k="copa701", nome="Copa Vista Mar 701", curto="Copa 701", bairro="Copacabana", end="Av. Atlântica, 1700 — ap. 701 (fictício)", preco=420, min=2, quartos=2, banhos=2, hosp=6, size="2q", dono="Marina Albuquerque", capa=SALA, fotos=[SALA, QUARTO, BANHO, COZINHA, STUDIO_MAR], limpeza=180, custo=120, adm=20),
    dict(k="atl1204", nome="Studio Atlântica 1204", curto="Studio 1204", bairro="Copacabana", end="Rua Barata Ribeiro, 500 — ap. 1204 (fictício)", preco=280, min=2, quartos=1, banhos=1, hosp=3, size="studio", dono="Roberto Teixeira", capa=STUDIO_MAR, fotos=[STUDIO_MAR, BANHO, COZINHA], limpeza=130, custo=90, adm=20),
    dict(k="ipa302", nome="Ipanema Varanda 302", curto="Ipanema 302", bairro="Ipanema", end="Rua Visconde de Pirajá, 200 — ap. 302 (fictício)", preco=520, min=3, quartos=2, banhos=2, hosp=5, size="2q", dono="Helena e Paulo Duarte", capa=VARANDA, fotos=[VARANDA, SALA, QUARTO, BANHO], limpeza=200, custo=140, adm=22),
    dict(k="bot805", nome="Botafogo Pão de Açúcar 805", curto="Botafogo 805", bairro="Botafogo", end="Praia de Botafogo, 300 — ap. 805 (fictício)", preco=390, min=2, quartos=2, banhos=1, hosp=4, size="2q", dono="Carla Menezes", capa=BOTAFOGO, fotos=[BOTAFOGO, QUARTO, COZINHA, BANHO], limpeza=170, custo=110, adm=20),
    dict(k="lapa201", nome="Loft Lapa Arcos 201", curto="Lapa 201", bairro="Lapa", end="Rua Joaquim Silva, 50 — ap. 201 (fictício)", preco=220, min=2, quartos=1, banhos=1, hosp=2, size="1q", dono="Thiago Ramos", capa=LAPA, fotos=[LAPA, BANHO, COZINHA], limpeza=110, custo=80, adm=18),
    dict(k="leb1101", nome="Leblon Família 1101", curto="Leblon 1101", bairro="Leblon", end="Av. Delfim Moreira, 900 — ap. 1101 (fictício)", preco=680, min=3, quartos=3, banhos=3, hosp=8, size="3q", dono="Família Vasconcellos", capa=SALA, fotos=[SALA, VARANDA, QUARTO, BANHO, COZINHA], limpeza=250, custo=170, adm=20),
]
for i, im in enumerate(IMOVEIS):
    im["lid"] = uid("listing", im["k"]); im["aid"] = uid("apartment", im["k"]); im["pid"] = uid("property", im["k"]); im["acid"] = uid("acomodacao", im["k"])
    im["ordem"] = i

out.append(f"""insert into public.ah_clientes (id, nome, documento, email, telefone, cidade, plano, blocos, ativo, observacoes, mensalidade, dia_vencimento)
values ('{CLI}', 'Anjo Host Demo', null, 'demo@anjohost.com.br', null, 'Rio de Janeiro', 'interno', array['operacao','comercial','gestao','financeiro'], true, 'Cliente de demonstração com dados fictícios de todos os módulos.', 0, 10)
on conflict (id) do update set nome = excluded.nome, ativo = true;""")

POLITICA = uid("politica", "moderada")
ins("politicas_cancelamento", [dict(id=POLITICA, cliente_id=CLI, nome="Moderada", padrao=True, regras=[{"dias_antes": 5, "reembolso_pct": 100}, {"dias_antes": 1, "reembolso_pct": 50}])])

GUIA = lambda im: {
    "endereco": im["end"], "wifi_rede": f"AnjoHost_{im['curto'].replace(' ', '')}", "wifi_senha": "hospede2027",
    "chegada": "Portaria 24h. Informe seu nome na recepção; a chave fica no cofre com a senha enviada no dia da entrada.",
    "regras": "Sem festas. Silêncio das 22h às 8h. Não é permitido fumar dentro do apartamento.",
    "recomendacoes": "Padaria na esquina, mercado a 2 quadras, praia a 5 minutos a pé.",
}
ins("ch_listings", [dict(id=im["lid"], cliente_id=CLI, name=im["nome"], short_name=im["curto"], base_price=im["preco"], min_stay=im["min"], max_guests=im["hosp"],
    active=True, sort_order=im["ordem"], proprietario=im["dono"], taxa_limpeza=im["limpeza"], custo_limpeza=im["custo"], taxa_adm_pct=im["adm"],
    hora_entrada_padrao="15:00", hora_saida_padrao="11:00", contrato_fim=date(2027, 12, 31), politica_id=POLITICA, guia=GUIA(im)) for im in IMOVEIS])

# ---------------------------------------------------------------- reservas
CANAIS = [("airbnb", 45), ("booking", 28), ("direto", 12), ("expedia", 8), ("decolar", 7)]
COMISSAO = {"airbnb": 15, "booking": 16, "expedia": 18, "decolar": 15, "direto": 0}
NOMES = ["Ana Souza", "Bruno Lima", "Camila Rocha", "Diego Martins", "Elisa Ferreira", "Felipe Araújo", "Gabriela Nunes", "Henrique Castro", "Isabela Moura", "João Pedro Alves",
         "Karina Lopes", "Lucas Barros", "Mariana Costa", "Nicolás Gómez", "Olivia Smith", "Pedro Henrique", "Rafaela Dias", "Sophie Martin", "Thomas Müller", "Valentina Rossi",
         "William Brown", "Yasmin Freitas", "Zoe Johnson", "Carlos Eduardo", "Beatriz Ramos", "Matías Fernández", "Laura Pires", "André Vieira", "Juliana Teles", "Emma Wilson",
         "Rodrigo Pacheco", "Fernanda Gomes", "Lucía Torres", "Daniel Kim", "Patrícia Melo", "Gustavo Reis", "Chloé Dubois", "Renata Campos", "Marcelo Duarte", "Sofia Andrade"]

def sazonal(d):
    if (d.month == 12 and d.day >= 27) or (d.month == 1 and d.day <= 2): return 2.0
    if d.month == 2 and 5 <= d.day <= 17: return 1.6
    if d.month in (1, 7): return 1.2
    if d.weekday() in (4, 5): return 1.15
    return 1.0

reservas = []
n_codigo = 0
for im in IMOVEIS:
    d = INICIO + timedelta(days=random.randint(0, 4))
    while d < FIM:
        futuro = d > HOJE
        gap = random.choice([0, 0, 1, 1, 2, 3, 4]) if not futuro else random.choice([0, 1, 2, 3, 5, 7, 9])
        if (d.month == 12 and d.day >= 26) or (d.month == 1 and d.day <= 2):
            gap = 0
        d += timedelta(days=gap)
        noites = max(im["min"], random.choice([2, 3, 3, 4, 4, 5, 6, 7]))
        if d.month == 12 and 26 <= d.day <= 28:
            noites = max(noites, 5)
        fim = d + timedelta(days=noites)
        if fim > FIM:
            break
        canal = random.choices([c for c, _ in CANAIS], [w for _, w in CANAIS])[0]
        diaria = sum(im["preco"] * sazonal(d + timedelta(days=i)) for i in range(noites)) / noites
        total = round(diaria * noites + im["limpeza"], 2)
        cancelada = random.random() < 0.05 and d > INICIO + timedelta(days=20)
        n_codigo += 1
        nome = random.choice(NOMES)
        hosp = random.randint(1, im["hosp"])
        r = dict(id=uid("booking", im["k"], d.isoformat()), listing=im, nome=nome, hosp=hosp, canal=canal, ci=d, co=fim, noites=noites, total=total,
                 status="cancelada" if cancelada else "confirmada", codigo=f"HM{100000 + n_codigo * 37}" if canal == "airbnb" else (f"{4100000000 + n_codigo * 911}" if canal == "booking" else None))
        r["pago"] = total if (fim <= HOJE or canal != "direto") else round(total * 0.5, 2)
        r["tel"] = f"+55 21 90000-{1000 + n_codigo:04d}"
        r["email"] = nome.split()[0].lower().replace("é", "e").replace("í", "i").replace("á", "a").replace("ü", "u").replace("ó", "o").replace("ú", "u") + f"{n_codigo}@exemplo.com"
        reservas.append(r)
        d = fim

ins("ch_bookings", [dict(id=r["id"], cliente_id=CLI, listing_id=r["listing"]["lid"], guest_name=r["nome"], guests=r["hosp"], phone=r["tel"], email=r["email"], channel=r["canal"],
    check_in=r["ci"], check_out=r["co"], total=r["total"], status=r["status"], notes=None, valor_pago=r["pago"] if r["status"] != "cancelada" else 0,
    hora_entrada=random.choice([None, None, None, "13:00", "18:00", "22:00"]), hora_saida=random.choice([None, None, None, None, "13:00"]), ota_code=r["codigo"],
    created_at=datetime.combine(r["ci"] - timedelta(days=random.randint(3, 60)), datetime.min.time()) + timedelta(hours=random.randint(8, 22))) for r in reservas])

# precos especiais (Reveillon e Carnaval) no calendario
tarifas = []
for im in IMOVEIS:
    for dd in [date(2026, 12, 28) + timedelta(days=i) for i in range(5)]:
        tarifas.append(dict(cliente_id=CLI, listing_id=im["lid"], date=dd, price=round(im["preco"] * 2.0), min_stay=5, closed=False))
    for dd in [date(2027, 2, 6) + timedelta(days=i) for i in range(5)]:
        tarifas.append(dict(cliente_id=CLI, listing_id=im["lid"], date=dd, price=round(im["preco"] * 1.6), min_stay=4, closed=False))
ins("ch_rates", tarifas)

ins("fin_canais", [dict(id=uid("canal", c), cliente_id=CLI, canal=c, comissao_pct=p) for c, p in COMISSAO.items()])

# despesas mensais
lanc = []
mes = date(2026, 6, 1)
while mes <= date(2027, 1, 1):
    for im in IMOVEIS:
        base = im["preco"]
        for cat, val, quem in [("Condomínio", base * 2.2, "proprietario"), ("IPTU", base * 0.45, "proprietario"), ("Energia", base * 0.6 + random.randint(-30, 60), "proprietario"),
                               ("Internet", 120, "proprietario"), ("Enxoval e reposição", random.choice([0, 0, 85, 140, 220]), "gestora")]:
            if val > 0:
                lanc.append(dict(id=uid("lanc", im["k"], mes, cat), cliente_id=CLI, listing_id=im["lid"], data=mes + timedelta(days=9), tipo="despesa", categoria=cat, descricao=f"{cat} {mes.strftime('%m/%Y')}", valor=round(val, 2), quem_paga=quem))
        if random.random() < 0.35:
            item, v = random.choice([("Manutenção ar-condicionado", 280), ("Troca de chuveiro", 190), ("Reparo de fechadura", 150), ("Pintura de parede", 420)])
            lanc.append(dict(id=uid("lanc", im["k"], mes, "manut"), cliente_id=CLI, listing_id=im["lid"], data=mes + timedelta(days=random.randint(10, 25)), tipo="despesa", categoria="Manutenção", descricao=item, valor=v, quem_paga="proprietario"))
    mes = (mes + timedelta(days=32)).replace(day=1)
ins("fin_lancamentos", lanc)

# pagamentos das reservas diretas
ins("hosp_pagamentos", [dict(id=uid("pag", r["id"], j), cliente_id=CLI, booking_id=r["id"], data=r["ci"] - timedelta(days=d), valor=round(v, 2), forma=f, observacao=o)
    for r in reservas if r["canal"] == "direto" and r["status"] != "cancelada"
    for j, (d, v, f, o) in enumerate([(20, r["total"] * 0.5, "pix", "Sinal 50%")] + ([(0, r["total"] * 0.5, "pix", "Saldo no check-in")] if r["co"] <= HOJE else []))])

# tarefas de limpeza (uma por saida) + algumas de manutencao
tarefas = []
for i, (k, titulo, dd, st) in enumerate([("copa701", "Revisão do ar-condicionado da suíte", HOJE + timedelta(days=2), "pendente"), ("lapa201", "Trocar resistência do chuveiro", HOJE, "em_andamento"),
                                          ("ipa302", "Vistoria trimestral", HOJE + timedelta(days=5), "pendente"), ("bot805", "Entregar chaves extras na portaria", HOJE - timedelta(days=3), "concluida")]):
    im = next(x for x in IMOVEIS if x["k"] == k)
    tarefas.append(dict(id=uid("tarefa-m", i), cliente_id=CLI, listing_id=im["lid"], booking_id=None, tipo="manutencao" if "Trocar" in titulo or "Revisão" in titulo else ("vistoria" if "Vistoria" in titulo else "entrega_chaves"),
        titulo=titulo, data=dd, inicio_apos=None, terminar_ate=None, proxima_entrada=None, status=st, automatica=False, observacao="Criada na demonstração"))
ins("op_tarefas", tarefas)
# as limpezas de saida sao criadas pelo gatilho da reserva; aqui so ajusto o status
out.append(f"update public.op_tarefas set status = 'concluida' where cliente_id = '{CLI}' and tipo = 'limpeza' and automatica and data < '{HOJE}' and status = 'pendente';")
out.append(f"update public.op_tarefas set status = 'em_andamento' where cliente_id = '{CLI}' and tipo = 'limpeza' and automatica and data = '{HOJE}' and status = 'pendente';")

# avaliacoes
COMENT = {5: ["Apartamento impecável, exatamente como nas fotos. Check-in muito fácil!", "Localização perfeita e anfitrião super atencioso. Voltaremos!", "Tudo limpo, cama confortável e vista incrível.", "Melhor estadia que já tivemos no Rio."],
          4: ["Ótimo apartamento, só o chuveiro demorou a esquentar.", "Muito bom, mas o barulho da rua à noite incomoda um pouco.", "Gostamos bastante, faltou um pouco mais de utensílios na cozinha."],
          3: ["Localização boa, mas o ar-condicionado do quarto fazia barulho."]}
avs = []
for r in reservas:
    if r["co"] > HOJE or r["status"] == "cancelada" or r["canal"] not in ("airbnb", "booking") or random.random() > 0.65:
        continue
    n5 = random.choices([5, 4, 3], [70, 25, 5])[0]
    esc = 5 if r["canal"] == "airbnb" else 10
    nota = n5 if esc == 5 else {5: random.choice([9.6, 10.0, 9.2]), 4: random.choice([8.3, 8.8]), 3: 7.1}[n5]
    respondida = r["co"] < HOJE - timedelta(days=7) or random.random() < 0.3
    avs.append(dict(id=uid("av", r["id"]), cliente_id=CLI, listing_id=r["listing"]["lid"], booking_id=r["id"], canal=r["canal"], hospede=r["nome"], nota=nota, escala=esc,
        comentario=random.choice(COMENT[n5]), resposta=(f"Obrigado, {r['nome'].split()[0]}! Foi um prazer receber você. Volte sempre!" if respondida else None),
        respondida_em=(datetime.combine(r["co"] + timedelta(days=3), datetime.min.time()) if respondida else None), data=r["co"] + timedelta(days=random.randint(1, 5))))
ins("avaliacoes", avs)

# regua de mensagens
MODELOS = [("confirmacao", 0, "09:00", "Confirmação da reserva", "Olá, {primeiro_nome}! Sua reserva no {imovel} está confirmada de {entrada} a {saida}. Qualquer dúvida, é só chamar por aqui."),
           ("antes_entrada", -2, "10:00", "Dois dias antes", "Oi, {primeiro_nome}! Faltam 2 dias para sua chegada. Aqui está o guia do apartamento: {link_guia}"),
           ("dia_entrada", 0, "12:00", "Dia da entrada", "Bem-vindo(a)! O check-in é a partir das {hora_entrada}. A senha do cofre é enviada às 14h."),
           ("dia_saida", 0, "08:00", "Dia da saída", "Bom dia! O check-out é até {hora_saida}. Deixe as chaves no cofre. Obrigado pela estadia!")]
ins("msg_modelos", [dict(id=uid("modelo", g), cliente_id=CLI, nome=n, gatilho=g, dias=dd, hora=h, texto=t, ativo=True, ordem=i) for i, (g, dd, h, n, t) in enumerate(MODELOS)])
envios = []
for r in reservas:
    if r["status"] == "cancelada" or r["ci"] > HOJE + timedelta(days=2):
        continue
    for g, dd, h, n, t in MODELOS:
        alvo = r["co"] if g == "dia_saida" else (r["ci"] + timedelta(days=dd) if g != "confirmacao" else r["ci"] - timedelta(days=30))
        if alvo <= HOJE:
            envios.append(dict(id=uid("envio", r["id"], g), cliente_id=CLI, modelo_id=uid("modelo", g), booking_id=r["id"], status="enviada",
                               enviada_em=datetime.combine(max(alvo, INICIO), datetime.min.time()) + timedelta(hours=int(h[:2]) + 3)))
ins("msg_envios", envios)

# agente IA: configuracao e base de conhecimento
ins("ia_agente", [dict(id=uid("agente"), cliente_id=CLI, nome="Anjo", tom="acolhedor", assinatura="Equipe Anjo Host Demo", instrucoes="Sempre ofereça o guia digital do apartamento.", liberar_acesso_no_dia=True)])
ins("ia_conhecimento", [dict(id=uid("kb", i), cliente_id=CLI, listing_id=None, pergunta=p, resposta=a, ativo=True) for i, (p, a) in enumerate([
    ("Aceita pet?", "Aceitamos pets de pequeno porte no Copa 701 e no Botafogo 805, com taxa de R$ 80 por estadia. Nos demais não."),
    ("Tem vaga de garagem?", "Só o Leblon 1101 e o Ipanema 302 têm vaga, sujeita a disponibilidade. Avise com antecedência."),
    ("Posso fazer check-in antecipado?", "Sim, a partir das 12h por R$ 60, se não houver saída no mesmo dia. Confirmamos na véspera."),
    ("Tem roupa de cama e toalhas?", "Sim, todas as unidades têm enxoval completo, trocado a cada limpeza.")])])

# ocorrencias com plano de acao
def plano(resumo, grav, passos, prazos, provas, msgs, alerta):
    return {"resumo": resumo, "gravidade": grav, "passos": passos, "prazos": [{"acao": a, "prazo": p} for a, p in prazos], "provas": provas, "mensagens": [{"para": d, "texto": t} for d, t in msgs], "alerta": alerta}
r_dano = next(r for r in reservas if r["listing"]["k"] == "copa701" and r["canal"] == "airbnb" and r["co"] < HOJE - timedelta(days=5))
r_ck = next(r for r in reservas if r["listing"]["k"] == "lapa201" and r["co"] < HOJE)
r_av = next(r for r in reservas if r["listing"]["k"] == "bot805" and r["canal"] == "booking" and r["co"] < HOJE)
ins("ocorrencias", [
    dict(id=uid("oc", 1), cliente_id=CLI, booking_id=r_dano["id"], listing_id=r_dano["listing"]["lid"], tipo="dano", canal="airbnb", descricao="Hóspede saiu e a TV da sala está com a tela trincada. Temos fotos da vistoria de antes da reserva.",
         plano=plano("TV danificada durante a estadia; há fotos de antes, o que favorece o pedido de reembolso.", "media",
                     ["Fotografar e filmar a TV hoje, com data visível", "Separar as fotos da vistoria anterior à reserva", "Pedir orçamento do conserto ou nota fiscal da TV", "Abrir o pedido de reembolso por dano no Airbnb", "Registrar tudo na conversa da plataforma"],
                     [("Abrir o pedido de reembolso no Airbnb", "até 14 dias após o check-out"), ("Enviar orçamento", "em até 3 dias")], ["Fotos de antes e depois", "Orçamento ou nota fiscal", "Print da conversa com o hóspede"],
                     [("hospede", f"Olá, {r_dano['nome'].split()[0]}! Na vistoria após sua saída encontramos a tela da TV trincada. Vamos abrir o pedido pela plataforma, com as fotos. Se quiser comentar algo, fico à disposição."),
                      ("proprietario", "Marina, encontramos a TV da sala trincada após a última saída. Já temos fotos de antes e depois e vamos pedir o reembolso pelo Airbnb. Te mantenho informada.")],
                     "Não combine pagamento por fora da plataforma: perde-se a cobertura."), status="andamento", notas="Orçamento pedido à assistência técnica.", created_at=datetime.combine(r_dano["co"], datetime.min.time()) + timedelta(hours=14)),
    dict(id=uid("oc", 2), cliente_id=CLI, booking_id=r_ck["id"], listing_id=r_ck["listing"]["lid"], tipo="checkout", canal=r_ck["canal"], descricao="Hóspede ainda no apartamento às 13h e a próxima entrada é às 15h.",
         plano=plano("Atraso no check-out com entrada no mesmo dia.", "alta", ["Ligar para o hóspede e combinar saída imediata", "Avisar a equipe de limpeza do novo horário", "Se necessário, oferecer bagageiro"], [("Saída do hóspede", "hoje até 13h30")], ["Print do horário de saída combinado"],
                     [("hospede", "Oi! O check-out era às 11h e temos outro hóspede chegando às 15h. Consegue liberar o apartamento até 13h30? Se precisar, guardamos suas malas.")], ""),
         status="resolvida", notas="Hóspede saiu às 13h20.", created_at=datetime.combine(r_ck["co"], datetime.min.time()) + timedelta(hours=16)),
    dict(id=uid("oc", 3), cliente_id=CLI, booking_id=r_av["id"], listing_id=r_av["listing"]["lid"], tipo="avaliacao", canal="booking", descricao="Avaliação 7,1 reclamando do barulho do ar-condicionado, que foi consertado no dia seguinte ao relato.",
         plano=plano("Avaliação negativa sobre problema já resolvido.", "baixa", ["Responder publicamente com educação, explicando o conserto", "Registrar a manutenção feita", "Pedir revisão à plataforma só se houver violação das regras"], [], ["Nota do técnico"],
                     [("plataforma", "Obrigado pelo retorno. O ar-condicionado foi revisado no dia seguinte ao seu aviso e está funcionando perfeitamente. Esperamos receber você de novo.")], ""),
         status="resolvida", notas=None, created_at=datetime.combine(r_av["co"] + timedelta(days=3), datetime.min.time()) + timedelta(hours=10)),
])

# ---------------------------------------------------------------- limpezas (modulo Limpezas)
EMP = uid("company", "demo")
ins("companies", [dict(id=EMP, cliente_id=CLI, name="Anjo Host Demo — Gestão", contact_name="Operação", email="operacao@exemplo.com", phone="+55 21 90000-0001", is_anjohost_cleaning_client=True)])
ins("apartments", [dict(id=im["aid"], cliente_id=CLI, name=im["nome"], company_id=EMP, address=im["end"], neighborhood=im["bairro"], size=im["size"], bedrooms=im["quartos"], bathrooms=im["banhos"],
    access_info="Chave no cofre da portaria. Senha do cofre: enviada pela operação.", wifi=f"AnjoHost_{im['curto'].replace(' ', '')}", notes="Imóvel de demonstração", photo_path=im["capa"], with_laundry=im["quartos"] >= 2) for im in IMOVEIS])
ins("apartment_prices", [dict(apartment_id=im["aid"], price=im["custo"], cliente_id=CLI) for im in IMOVEIS])
EQUIPE = ["Rita", "Joana", "Simone", "Cláudia"]
CHECK = [{"label": l, "done": True} for l in ["Quartos arrumados", "Banheiros higienizados", "Cozinha e louça", "Enxoval trocado", "Lixo retirado", "Amenities repostos", "Fotos antes e depois"]]
limps, midias = [], []
concluidas = [r for r in reservas if r["status"] != "cancelada" and r["co"] < HOJE]
for r in reservas:
    if r["status"] == "cancelada" or r["co"] > HOJE + timedelta(days=30):
        continue
    im = r["listing"]
    cid = uid("cleaning", r["id"])
    feita = r["co"] < HOJE
    quem = random.choice(EQUIPE)
    limps.append(dict(id=cid, cliente_id=CLI, apartment_id=im["aid"], scheduled_date=r["co"], scheduled_time="11:00", status="concluida" if feita else ("em_andamento" if r["co"] == HOJE else "agendada"),
        cleaning_type="Saída", price=im["limpeza"], cleaner_pay=im["custo"], checklist=CHECK if feita else [dict(x, done=False) for x in CHECK], notes=f"Equipe: {quem}" + (" — tudo em ordem." if feita else ""),
        completed_at=(datetime.combine(r["co"], datetime.min.time()) + timedelta(hours=14, minutes=random.randint(0, 50))) if feita else None, source="demo", extras={}))
    if feita and r in concluidas[-40:]:
        for j, (fase, url) in enumerate([("antes", Q_SUJO), ("antes", C_SUJA), ("antes", B_SUJO), ("antes", S_SUJA), ("depois", QUARTO), ("depois", COZINHA), ("depois", BANHO), ("depois", im["capa"])]):
            midias.append(dict(id=uid("media", cid, j), cliente_id=CLI, cleaning_id=cid, media_type="photo", path=url, phase=fase,
                               created_at=datetime.combine(r["co"], datetime.min.time()) + timedelta(hours=11 + (j // 4) * 3, minutes=j * 4)))
ins("cleanings", limps)
ins("cleaning_media", midias)
ins("maintenance_tickets", [dict(id=uid("mt", i), cliente_id=CLI, apartment_id=next(x for x in IMOVEIS if x["k"] == k)["aid"], title=t, description=d, priority=p, status=s, due_date=HOJE + timedelta(days=dd),
    resolution=res, completed_at=(datetime.combine(HOJE - timedelta(days=2), datetime.min.time()) if s == "concluido" else None)) for i, (k, t, d, p, s, dd, res) in enumerate([
    ("copa701", "Ar-condicionado da suíte pingando", "Equipe de limpeza notou água no piso.", "alta", "aberto", 2, None),
    ("lapa201", "Chuveiro sem aquecer", "Hóspede relatou água fria.", "alta", "em_andamento", 0, None),
    ("bot805", "Lâmpada da varanda queimada", "", "baixa", "concluido", -2, "Lâmpada trocada pela equipe.")])])

# ---------------------------------------------------------------- operacao (check-ins e demandas)
chk = []
for r in reservas:
    if r["status"] == "cancelada" or not (HOJE - timedelta(days=30) <= r["ci"] <= HOJE + timedelta(days=21)):
        continue
    passado = r["ci"] < HOJE
    hoje = r["ci"] == HOJE
    chk.append(dict(id=uid("checkin", r["id"]), cliente_id=CLI, external_id=r["id"], property=r["listing"]["nome"], listing_id=r["listing"]["lid"], guest_name=r["nome"], guest_phone=r["tel"], guests_count=r["hosp"],
        channel={"airbnb": "Airbnb", "booking": "Booking", "direto": "Direto", "expedia": "Expedia", "decolar": "Decolar"}[r["canal"]], source="demo", confirmation_code=r["codigo"],
        checkin_at=datetime.combine(r["ci"], datetime.min.time()) + timedelta(hours=18), checkout_at=datetime.combine(r["co"], datetime.min.time()) + timedelta(hours=14),
        guest_arrival_time=random.choice(["15:00", "16:30", "19:00", "21:00"]), status="realizado" if passado else "previsto",
        docs_requested=passado or hoje or r["ci"] <= HOJE + timedelta(days=3), docs_sent=passado or (hoje and random.random() < 0.7), code_sent=passado or hoje, code_received=passado,
        cleaning_done=passado or hoje, in_person=random.random() < 0.15, notes="" if random.random() < 0.8 else "Chega de madrugada, deixar luz da portaria avisada."))
ins("checkins", chk)
ins("demands", [dict(id=uid("dem", i), cliente_id=CLI, title=t, description=d, category=c, priority=p, status=s, property=next(x for x in IMOVEIS if x["k"] == k)["nome"], listing_id=next(x for x in IMOVEIS if x["k"] == k)["lid"],
    guest_name=g, shift="day", access_mode=a, result=res, created_at=datetime.combine(HOJE - timedelta(days=dd), datetime.min.time()) + timedelta(hours=10)) for i, (k, t, d, c, p, s, g, a, res, dd) in enumerate([
    ("lapa201", "Chuveiro sem água quente", "Hóspede pediu conserto ainda hoje.", "manutencao", "alta", "em_andamento", "Daniel Kim", "hora_marcada", None, 0),
    ("copa701", "Pedido de travesseiros extras", "2 travesseiros e 1 manta.", "atendimento", "baixa", "finalizada", "Ana Souza", "com_hospede", "Entregue na portaria às 18h.", 2),
    ("ipa302", "Controle do ar sem pilha", "", "utilidades", "media", "finalizada", "Thomas Müller", "entrada_autorizada", "Pilhas trocadas.", 5),
    ("leb1101", "Proprietário quer visitar o imóvel", "Visita no próximo intervalo entre reservas.", "proprietario", "baixa", "aberta", None, "sem_hospede", None, 1),
    ("bot805", "Infiltração no teto do banheiro", "Vizinho de cima avisado; aguardando síndico.", "manutencao", "urgente", "pendente", None, "sem_hospede", None, 3)])])

# ---------------------------------------------------------------- portal do proprietario
CANAL_PROP = {"airbnb": "Airbnb", "booking": "Booking", "direto": "Direto", "expedia": "Expedia", "decolar": "Decolar"}
ins("properties", [dict(id=im["pid"], cliente_id=CLI, name=im["nome"], neighborhood=im["bairro"], city="Rio de Janeiro", admin_fee_pct=im["adm"], area_m2=40 + im["quartos"] * 25, photo_url=im["capa"],
    rating=round(random.uniform(4.75, 4.98), 2), reviews_count=random.randint(18, 140), sale_value_base=im["preco"] * 3200, traditional_rent=im["preco"] * 9, contract_start="2026-03-01",
    retain_admin_fee=False, retain_cleaning_fee=True, owner_id=RAW(f"{MASTER}::text")) for im in IMOVEIS])
out.append(f"insert into public.property_owners (property_id, user_id, cliente_id) select p.id, {MASTER}, '{CLI}' from public.properties p where p.cliente_id = '{CLI}' and {MASTER} is not null on conflict do nothing;")
ins("reservations", [dict(id=uid("res", r["id"]), cliente_id=CLI, property_id=r["listing"]["pid"], external_uid=r["id"], guest_name=r["nome"], guests=r["hosp"], check_in=r["ci"], check_out=r["co"],
    check_in_time="15:00", check_out_time="11:00", channel=CANAL_PROP[r["canal"]], source="demo", status="canceled" if r["status"] == "cancelada" else "confirmed",
    total_value=r["total"], base_value=round(r["total"] * (1 - COMISSAO[r["canal"]] / 100) - r["listing"]["limpeza"], 2), cleaning_fee=r["listing"]["limpeza"], channel_fee=round(r["total"] * COMISSAO[r["canal"]] / 100, 2), override_value=None) for r in reservas])
custos = []
mes = date(2026, 6, 1)
while mes <= date(2027, 2, 1):
    for im in IMOVEIS:
        for cat, val in [("Condomínio", im["preco"] * 2.2), ("IPTU", im["preco"] * 0.45), ("Energia", im["preco"] * 0.6), ("Internet", 120)]:
            custos.append(dict(id=uid("pc", im["k"], mes, cat), cliente_id=CLI, property_id=im["pid"], month=mes.isoformat(), kind="fixed", category=cat, amount=round(val, 2)))
    mes = (mes + timedelta(days=32)).replace(day=1)
ins("property_costs", custos)
ins("owner_blocks", [dict(id=uid("blk", 1), cliente_id=CLI, property_id=next(x for x in IMOVEIS if x["k"] == "leb1101")["pid"], start_date=date(2027, 1, 20), end_date=date(2027, 1, 24), kind="owner", note="Uso do proprietário", guest_full_name="Família Vasconcellos", guests_count=4)])

# ---------------------------------------------------------------- inventario
ins("acomodacoes", [dict(id=im["acid"], cliente_id=CLI, nome=im["nome"], apelido=im["curto"], bairro=im["bairro"], endereco=im["end"], predio=im["end"].split(",")[0], portaria="24h", wifi=f"AnjoHost_{im['curto'].replace(' ', '')} / hospede2027",
    guests=str(im["hosp"]), tipo_cama="Casal queen + sofá-cama" if im["quartos"] > 1 else "Casal queen", in_out="15h / 11h", proprietario=im["dono"], proprietario_telefone="+55 21 90000-0000",
    fotos=RAW("array[" + ",".join(q(u) for u in im["fotos"]) + "]::text[]"), fotos_comodos={"sala": [im["fotos"][0]], "quarto": [QUARTO], "banheiro": [BANHO], "cozinha": [COZINHA]},
    infos="Imóvel de demonstração com dados fictícios.", ordem=im["ordem"]) for im in IMOVEIS])
ins("vistorias", [dict(id=uid("vist", im["k"], n), cliente_id=CLI, acomodacao_id=im["acid"], tipo=t, categoria="Rotina", data=HOJE - timedelta(days=dd), hora="10:00", equipe=random.choice(EQUIPE), supervisor="Operação",
    finalizada=True, finalizada_em=(HOJE - timedelta(days=dd)).isoformat(), resultado="Aprovada" if n else "Aprovada com ressalvas", observacoes=("Tudo em ordem." if n else "Trocar 2 toalhas manchadas."),
    itens={"sala": "ok", "quarto": "ok", "banheiro": "ok" if n else "atenção", "cozinha": "ok"}, avarias={} if n else {"banheiro": "Toalhas manchadas"}) for im in IMOVEIS for n, (t, dd) in enumerate([("Entrada", 160), ("Periódica", 20)])])

# ---------------------------------------------------------------- CRM (captacao)
ins("leads", [dict(id=uid("lead", i), cliente_id=CLI, proprietario=p, celular=f"+55 21 90000-2{i:03d}", email=None, bairro=b, endereco_completo=None, etapa=e, tipo="captacao_temporada", origem=o,
    observacoes=obs, motivo_perda=("Preferiu aluguel tradicional" if e == "perdido" else None), created_at=datetime.combine(HOJE - timedelta(days=dd), datetime.min.time()) + timedelta(hours=11)) for i, (p, b, e, o, obs, dd) in enumerate([
    ("Luciana Prado", "Copacabana", "novo", "Instagram", "2 quartos na Av. Atlântica, mobiliado.", 1),
    ("Eduardo Faria", "Ipanema", "em_contato", "Indicação", "Quer saber a rentabilidade antes de decidir.", 4),
    ("Sônia Martins", "Leblon", "negociacao", "Site", "Cobertura 3 quartos; pediu proposta com taxa de 18%.", 9),
    ("Ricardo Neves", "Botafogo", "concluido", "WhatsApp", "Contrato assinado; entra em janeiro.", 20),
    ("Patrícia Lemos", "Flamengo", "perdido", "Instagram", "", 35),
    ("Fábio Coelho", "Lapa", "novo", "Calculadora do site", "Studio reformado.", 0),
    ("Adriana Siqueira", "Copacabana", "em_contato", "Indicação", "Dois imóveis no mesmo prédio.", 6)])])

out.insert(0, "begin;")
out.append("commit;")
out.append(f"""select 'reservas' t, count(*) from ch_bookings where cliente_id='{CLI}' union all select 'limpezas', count(*) from cleanings where cliente_id='{CLI}'
union all select 'fotos', count(*) from cleaning_media where cliente_id='{CLI}' union all select 'checkins', count(*) from checkins where cliente_id='{CLI}'
union all select 'reservas_prop', count(*) from reservations where cliente_id='{CLI}' union all select 'avaliacoes', count(*) from avaliacoes where cliente_id='{CLI}'
union all select 'lancamentos', count(*) from fin_lancamentos where cliente_id='{CLI}' union all select 'donos', count(*) from property_owners where cliente_id='{CLI}';""")
open("/home/claude/demo/demo.sql", "w").write("\n".join(out))
print(len(reservas), "reservas;", len(limps), "limpezas;", len(midias), "fotos;", len(chk), "check-ins;", len(avs), "avaliacoes;", len(lanc), "lancamentos")
