"""Gera o SQL do cliente de demonstracao "Hostel Demo" (modulo Hotel, dados ficticios).

8 quartos: 5 privativos + 3 dormitorios, 24 unidades (5 quartos + 19 camas), cafe incluso,
hospedagens de 20 dias para tras ate 20 dias para frente, consumo, cafe e governanca de hoje.
Uso: python3 scripts/gerar_demo_hostel.py 2026-12-27 > /tmp/demo_hostel.sql
"""
import random, sys, uuid
from datetime import date, timedelta

random.seed(2701)
HOJE = date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else date.today()
CLI = "dddddddd-0000-4000-8000-0000000h05e1".replace("h", "a")
NS = uuid.UUID("7a2e3d4c-0000-4000-8000-000000000000")
_ids = {}
def uid(*k):  # ids sequenciais e deterministicos (comprimem bem e sao estaveis entre execucoes)
    key = "|".join(map(str, k))
    if key not in _ids:
        _ids[key] = f"7a2e0000-0000-4000-8000-{len(_ids) + 1:012x}"
    return _ids[key]

def q(v):
    if v is None: return "null"
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, (int, float)): return str(round(v, 2))
    if isinstance(v, date): return f"'{v.isoformat()}'"
    return "'" + str(v).replace("'", "''") + "'"

out = []
def ins(t, linhas):
    if not linhas: return
    cols = list(linhas[0].keys())
    for i in range(0, len(linhas), 200):
        vals = ",\n".join("(" + ",".join(q(l[c]) for c in cols) + ")" for l in linhas[i:i + 200])
        out.append(f"insert into public.{t} ({','.join(cols)}) values\n{vals}\non conflict do nothing;")

out.append(f"""insert into public.ah_clientes (id, nome, email, cidade, plano, tipo, blocos, ativo, observacoes, mensalidade, dia_vencimento)
values ('{CLI}', 'Hostel Demo', 'hostel.demo@anjohost.com.br', 'Rio de Janeiro', 'interno', 'hotel', array['operacao','comercial','gestao','financeiro','ia'], true,
 'Demonstração do módulo Hotel: hostel com 5 quartos privativos e 3 dormitórios (dados fictícios).', 0, 10)
on conflict (id) do update set nome = excluded.nome, tipo = 'hotel', ativo = true;""")
# limpa os dados de demonstracao anteriores para regerar com as datas de hoje
for t in ["htl_cafe", "htl_consumos", "htl_governanca", "htl_hospedagens", "htl_leitos", "htl_quartos", "htl_itens", "htl_config"]:
    out.append(f"delete from public.{t} where cliente_id = '{CLI}';")

ins("htl_config", [dict(cliente_id=CLI, cafe_inicio="07:00", cafe_fim="10:30", cafe_preco_avulso=25, hora_checkin="14:00", hora_checkout="11:00")])

QUARTOS = [
    ("101", "privativo", "Térreo", 2, 220, 0), ("102", "privativo", "Térreo", 2, 220, 0), ("103 Triplo", "privativo", "Térreo", 3, 290, 0),
    ("201 Família", "privativo", "1º andar", 4, 340, 0), ("202 Vista", "privativo", "1º andar", 2, 260, 0),
    ("Dorm Misto 8", "dormitorio", "2º andar", 8, 75, 8), ("Dorm Feminino 6", "dormitorio", "2º andar", 6, 80, 6), ("Dorm Misto 5", "dormitorio", "Térreo", 5, 70, 5),
]
quartos, leitos, unidades = [], [], []
for i, (nome, tipo, andar, cap, diaria, camas) in enumerate(QUARTOS):
    qid = uid("q", nome)
    quartos.append(dict(id=qid, cliente_id=CLI, nome=nome, tipo=tipo, andar=andar, capacidade=cap, diaria=diaria, cafe_incluso=True, ativo=True, ordem=i + 1))
    if tipo == "privativo":
        unidades.append((qid, None, cap, diaria))
    for n in range(camas):
        lid = uid("l", nome, n)
        lado = "baixo" if n % 2 == 0 else "cima"
        leitos.append(dict(id=lid, cliente_id=CLI, quarto_id=qid, nome=f"Cama {n // 2 + 1} ({lado})", ordem=n + 1, ativo=True))
        unidades.append((qid, lid, 1, diaria))
ins("htl_quartos", quartos)
ins("htl_leitos", leitos)

ITENS = [("Água mineral 500 ml", "frigobar", 6), ("Refrigerante lata", "frigobar", 8), ("Cerveja long neck", "bar", 14), ("Caipirinha", "bar", 22),
         ("Café da manhã avulso", "cafe", 25), ("Lavanderia (cesto)", "lavanderia", 35), ("Toalha extra", "outros", 10), ("Cadeado para armário", "outros", 15),
         ("Trilha Pedra Bonita (guiada)", "passeio", 140), ("Transfer aeroporto", "passeio", 95)]
itens = [dict(id=uid("i", n), cliente_id=CLI, nome=n, categoria=c, preco=p, ativo=True) for n, c, p in ITENS]
ins("htl_itens", itens)

NOMES = ["Lucas Ferreira", "Emma Schmidt", "Mateo González", "Ana Beatriz Lima", "Tom Walker", "Sofía Martínez", "Julia Costa", "Pierre Martin", "Camila Rocha",
         "Noah Johnson", "Valentina Rossi", "Gabriel Souza", "Hannah Müller", "Diego Herrera", "Mariana Alves", "Liam O'Connor", "Isabela Nunes", "Chloé Dubois",
         "Rafael Pinto", "Olivia Brown", "Martina López", "Pedro Henrique", "Yuki Tanaka", "Laura Gomes", "Jonas Berg", "Beatriz Moreira", "Santiago Ruiz",
         "Fernanda Dias", "Ethan Clark", "Lucía Fernández", "Thiago Barros", "Mia Fischer", "Bruno Carvalho", "Ava Wilson", "Joaquín Silva", "Larissa Teixeira"]
CANAIS = ["booking"] * 5 + ["hostelworld"] * 4 + ["airbnb"] * 2 + ["balcao", "whatsapp", "site", "expedia"]
hosp, cons, cafe, gov = [], [], [], []
inicio = HOJE - timedelta(days=20)
fim = HOJE + timedelta(days=20)
k = 0
for (qid, lid, cap, diaria) in unidades:
    d = inicio - timedelta(days=random.randint(0, 3))
    while d < fim:
        if random.random() < 0.22:  # noites vagas
            d += timedelta(days=random.randint(1, 2)); continue
        n = random.choice([1, 2, 2, 3, 3, 4, 5, 7]) if lid else random.choice([2, 3, 3, 4, 5])
        e, s = d, d + timedelta(days=n)
        if s > fim + timedelta(days=5): break
        k += 1
        nome = random.choice(NOMES)
        if s < HOJE: st = "finalizada"
        elif s == HOJE: st = random.choice(["hospedado", "hospedado", "finalizada"])  # saidas pendentes hoje
        elif e < HOJE: st = "hospedado"
        elif e == HOJE: st = random.choice(["hospedado", "reservada", "reservada"])
        else: st = "reservada"
        pessoas = 1 if lid else random.randint(1, cap)
        cafe_inc = random.random() > 0.12
        hid = uid("h", k)
        hosp.append(dict(id=hid, cliente_id=CLI, quarto_id=qid, leito_id=lid, hospede=nome, documento=None, telefone=None, email=None, pessoas=pessoas,
                         entrada=e, saida=s, canal=random.choice(CANAIS), status=st, cafe_incluso=cafe_inc, diaria=diaria,
                         observacoes=random.choice([None, None, None, "Chega tarde, depois das 22h", "Aniversário!", "Pediu cama de baixo", "Vegetariano no café"]),
                         pago=(st == "finalizada"), forma_pagamento=(random.choice(["Pix", "Cartão de crédito", "Pago no canal"]) if st == "finalizada" else None)))
        if st in ("finalizada", "hospedado"):
            for _ in range(random.choice([0, 0, 1, 2, 3])):
                it = random.choice(itens)
                qtd = random.choice([1, 1, 2]) if it["categoria"] in ("frigobar", "bar") else 1
                ult = min(s, HOJE) - timedelta(days=1) if min(s, HOJE) > e else e
                dia = e + timedelta(days=random.randint(0, max(0, (ult - e).days)))
                quando = f"{dia.isoformat()} {random.randint(10, 23):02d}:{random.randint(0, 59):02d}:00-03"
                cons.append(dict(id=uid("c", k, len(cons)), cliente_id=CLI, hospedagem_id=hid, item_id=it["id"], descricao=it["nome"], categoria=it["categoria"], quantidade=qtd, valor_unit=it["preco"], created_at=quando))
            if e < HOJE <= s and random.random() < 0.55:
                cafe.append(dict(id=uid("cf", k), cliente_id=CLI, hospedagem_id=hid, data=HOJE, pessoas=pessoas, avulso=not cafe_inc))
        d = s + timedelta(days=random.choice([0, 0, 1]))
ins("htl_hospedagens", hosp)
ins("htl_consumos", cons)
ins("htl_cafe", cafe)

# governanca de hoje: alguns quartos ja em andamento
STATUS = ["limpo", "limpando", "inspecionado", "sujo"]
for i, qq in enumerate(quartos[:5]):
    if i % 2 == 0:
        gov.append(dict(id=uid("g", qq["nome"]), cliente_id=CLI, quarto_id=qq["id"], data=HOJE, tipo="arrumacao", status=STATUS[i % 4], responsavel=random.choice(["Rosana", "Jéssica", "Marcos"])))
ins("htl_governanca", gov)

print("begin;\n" + "\n".join(out) + "\ncommit;")
print(f"-- {len(quartos)} quartos, {len(leitos)} camas, {len(hosp)} hospedagens, {len(cons)} consumos", file=sys.stderr)
