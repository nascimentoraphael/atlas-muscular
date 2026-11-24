// Planos de treino prontos (conteúdo original). Itens: [idExercicio, séries, repetições, descanso(s)]
window.PLANOS_PRONTOS = [
  {
    id: 'iniciante-corpo-inteiro', nome: 'Corpo inteiro para iniciantes', semanas: 4, nivel: 'iniciante', objetivo: 'hipertrofia',
    progressao: 'carga',
    descricao: 'Três treinos por semana que trabalham o corpo todo. Ideal para aprender os movimentos básicos.',
    dias: [
      { nome: 'Dia A', itens: [['agachamento-goblet', 3, '10–12', 90], ['supino-reto-com-halteres', 3, '10', 90], ['remada-unilateral-com-halter', 3, '10', 75], ['ponte-de-gluteo', 3, '12', 60], ['prancha', 3, '30 s', 45]] },
      { nome: 'Dia B', itens: [['leg-press', 3, '12', 90], ['desenvolvimento-com-halteres', 3, '10', 90], ['puxada-frontal', 3, '10', 75], ['stiff-com-halteres', 3, '10', 75], ['dead-bug', 3, '10', 45]] },
      { nome: 'Dia C', itens: [['afundo-com-halteres', 3, '10', 90], ['flexao-de-braco', 3, 'máx.', 75], ['remada-sentada-no-cabo', 3, '12', 75], ['elevacao-lateral', 3, '12', 60], ['abdominal-crunch', 3, '15', 45]] },
    ],
  },
  {
    id: 'abc-hipertrofia', nome: 'ABC Hipertrofia', semanas: 6, nivel: 'intermediario', objetivo: 'hipertrofia',
    progressao: 'series',
    descricao: 'Divisão clássica em três dias: empurrar, puxar e pernas. O volume sobe a cada duas semanas.',
    dias: [
      { nome: 'A · Peito, ombros e tríceps', itens: [['supino-reto-com-barra', 4, '8–10', 120], ['supino-inclinado-com-halteres', 3, '10–12', 90], ['crucifixo-no-cabo', 3, '12–15', 60], ['desenvolvimento-com-halteres', 3, '10', 90], ['elevacao-lateral', 3, '12–15', 60], ['triceps-na-polia-corda', 3, '12', 60]] },
      { nome: 'B · Costas e bíceps', itens: [['barra-fixa', 4, '6–10', 120], ['remada-curvada-com-barra', 4, '8–10', 120], ['remada-sentada-no-cabo', 3, '10–12', 90], ['face-pull', 3, '15', 60], ['rosca-direta-com-barra', 3, '10', 60], ['rosca-martelo', 3, '12', 60]] },
      { nome: 'C · Pernas e abdômen', itens: [['agachamento-livre', 4, '8–10', 150], ['stiff-com-barra', 3, '10', 120], ['leg-press', 3, '12', 90], ['mesa-flexora', 3, '12', 60], ['elevacao-de-panturrilha-em-pe', 4, '15', 45], ['elevacao-de-pernas-suspenso', 3, '12', 60]] },
    ],
  },
  {
    id: 'superior-inferior', nome: 'Superior / Inferior 4×', semanas: 8, nivel: 'intermediario', objetivo: 'hipertrofia',
    progressao: 'carga',
    descricao: 'Quatro treinos por semana alternando parte de cima e parte de baixo, com um dia mais pesado e outro mais leve.',
    dias: [
      { nome: 'Superior A (pesado)', itens: [['supino-reto-com-barra', 4, '5–6', 150], ['remada-curvada-com-barra', 4, '6–8', 150], ['desenvolvimento-militar-com-barra', 3, '6–8', 120], ['puxada-frontal', 3, '8–10', 90], ['triceps-testa', 3, '10', 60]] },
      { nome: 'Inferior A (pesado)', itens: [['agachamento-livre', 4, '5–6', 180], ['levantamento-terra', 3, '5', 180], ['afundo-com-halteres', 3, '8', 90], ['elevacao-de-panturrilha-em-pe', 4, '10', 60], ['prancha', 3, '45 s', 45]] },
      { nome: 'Superior B (volume)', itens: [['supino-inclinado-com-halteres', 4, '10–12', 90], ['remada-unilateral-com-halter', 4, '10–12', 75], ['elevacao-lateral', 4, '12–15', 60], ['face-pull', 3, '15', 60], ['rosca-alternada', 3, '12', 60], ['triceps-na-polia-corda', 3, '12', 60]] },
      { nome: 'Inferior B (volume)', itens: [['leg-press', 4, '12', 90], ['elevacao-de-quadril-com-barra', 4, '10', 90], ['mesa-flexora', 3, '12', 60], ['cadeira-extensora', 3, '15', 60], ['panturrilha-sentado', 4, '15', 45], ['prancha-lateral', 3, '30 s', 30]] },
    ],
  },
  {
    id: 'forca-5x5', nome: 'Força básica 5×5', semanas: 8, nivel: 'intermediario', objetivo: 'forca',
    progressao: 'carga',
    descricao: 'Poucos exercícios multiarticulares com cargas altas. Alterne os treinos A e B, três vezes por semana.',
    dias: [
      { nome: 'Treino A', itens: [['agachamento-livre', 5, '5', 180], ['supino-reto-com-barra', 5, '5', 180], ['remada-curvada-com-barra', 5, '5', 150]] },
      { nome: 'Treino B', itens: [['agachamento-livre', 5, '5', 180], ['desenvolvimento-militar-com-barra', 5, '5', 180], ['levantamento-terra', 1, '5', 180]] },
      { nome: 'Treino A', itens: [['agachamento-livre', 5, '5', 180], ['supino-reto-com-barra', 5, '5', 180], ['remada-curvada-com-barra', 5, '5', 150]] },
    ],
  },
  {
    id: 'casa-sem-equipamento', nome: 'Em casa, sem equipamento', semanas: 4, nivel: 'iniciante', objetivo: 'resistencia',
    progressao: 'series',
    descricao: 'Só com o peso do corpo. Bom para começar ou para semanas sem academia.',
    dias: [
      { nome: 'Dia 1 · Corpo inteiro', itens: [['agachamento-com-peso-corporal', 3, '15', 45], ['flexao-de-braco', 3, 'máx.', 60], ['ponte-de-gluteo', 3, '15', 45], ['superman', 3, '12', 45], ['prancha', 3, '30 s', 30]] },
      { nome: 'Dia 2 · Pernas e core', itens: [['afundo-lateral', 3, '10', 45], ['agachamento-com-peso-corporal', 3, '20', 45], ['bird-dog', 3, '10', 30], ['bicicleta', 3, '20', 30], ['prancha-lateral', 3, '20 s', 30]] },
      { nome: 'Dia 3 · Superior e core', itens: [['pike-push-up', 3, '8', 60], ['mergulho-no-banco', 3, '12', 60], ['flexao-de-braco', 3, 'máx.', 60], ['dead-bug', 3, '12', 30], ['abdominal-crunch', 3, '20', 30]] },
    ],
  },
  {
    id: 'mobilidade', nome: 'Mobilidade e alongamento', semanas: 2, nivel: 'iniciante', objetivo: 'mobilidade',
    progressao: 'nenhuma',
    descricao: 'Sessões curtas de 15 a 20 minutos para soltar quadril, coluna e ombros.',
    dias: [
      { nome: 'Sessão 1', itens: [['gato-vaca', 2, '45 s', 15], ['postura-da-crianca', 2, '45 s', 15], ['pombo-yoga', 2, '45 s', 15], ['alongamento-de-posteriores-sentado', 2, '45 s', 15], ['alongamento-de-peitoral-na-parede', 2, '30 s', 15]] },
      { nome: 'Sessão 2', itens: [['cachorro-olhando-para-baixo', 2, '45 s', 15], ['borboleta-alongamento', 2, '45 s', 15], ['alongamento-de-quadriceps-em-pe', 2, '30 s', 15], ['bird-dog', 2, '10', 15], ['gato-vaca', 2, '45 s', 15]] },
      { nome: 'Sessão 3', itens: [['postura-da-crianca', 2, '60 s', 15], ['pombo-yoga', 2, '60 s', 15], ['cachorro-olhando-para-baixo', 2, '45 s', 15], ['alongamento-de-posteriores-sentado', 2, '45 s', 15], ['borboleta-alongamento', 2, '60 s', 15]] },
    ],
  },
];
