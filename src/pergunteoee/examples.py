"""Example questions shown on both interfaces. Each one has a rule in the mock provider."""

EXAMPLES = (
    "Qual é o OEE médio de cada linha?",
    "Como ficam disponibilidade, performance e qualidade por linha?",
    "Quanto cada linha produziu em relação à meta?",
    "Quais motivos de parada somaram mais minutos?",
    "Qual produto teve mais refugo?",
    "Os dados são reais?",
)

# Extra entry points for the web interface: one per kind of answer (a line over time,
# a comparison between shifts, minutes of stoppage).
MORE = (
    "Qual foi a produção e a meta da linha L1 em cada data?",
    "Qual turno tem o melhor OEE médio?",
    "Quantos minutos cada linha ficou em parada não planejada?",
)
