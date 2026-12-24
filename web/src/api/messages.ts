/** A API responde em inglês; aqui ficam as mensagens que aparecem no uso normal da tela. */
const translations: [RegExp, string][] = [
  [/^Email or password is incorrect$/, 'E-mail ou senha incorretos.'],
  [/^Too many failed login attempts/, 'Muitas tentativas de login. Aguarde alguns minutos e tente de novo.'],
  [/^The current password is incorrect$/, 'A senha atual está incorreta.'],
  [/^A user with email (.+) already exists$/, 'Já existe um usuário com o e-mail $1.'],
  [/^A driver with this user or license/, 'Já existe um motorista com este usuário ou CNH.'],
  [/^User .+ does not exist or does not have the DRIVER role$/, 'Este usuário não existe ou não tem o perfil Motorista.'],
  [/^A vehicle with plate (.+) already exists$/, 'Já existe um veículo com a placa $1.'],
  [/^The driver already has an open route plan/, 'Este motorista já tem uma rota aberta nesta data.'],
  [/^The vehicle already has an open route plan/, 'Este veículo já tem uma rota aberta nesta data.'],
  [/^The load of (\d+) kg exceeds the vehicle capacity of (\d+) kg$/, 'A carga de $1 kg passa da capacidade do veículo, de $2 kg.'],
  [/^At least one delivery would arrive after its window ends$/, 'Pelo menos uma entrega chegaria depois do limite.'],
  [/^A delivery changed while the route was calculated/, 'Uma entrega mudou enquanto a rota era calculada. Confira e tente de novo.'],
  [/^Every delivery must be delivered, failed or cancelled/, 'Encerre todas as entregas antes de concluir a rota.'],
  [/^A plan with deliveries already in transit cannot be cancelled$/, 'A rota já tem entregas em andamento e não pode ser cancelada.'],
  [/^This delivery was already rescheduled$/, 'Esta entrega já foi reagendada.'],
  [/^Delivery status cannot transition/, 'A situação desta entrega mudou. Atualize a página e tente de novo.'],
  [/^Route plan status cannot transition/, 'A situação desta rota mudou. Atualize a página e tente de novo.'],
  [/^Delivery details cannot be changed/, 'Esta entrega já está em uma rota e não pode mais ser editada.'],
  [/(was modified by another request|is at version \d+)/, 'Outra pessoa alterou esta entrega. Atualize a página e tente de novo.'],
  [/^The delivery window must start before it ends$/, 'O início da janela precisa ser antes do fim.'],
  [/^Address search is not configured$/, 'A busca de endereço está desligada neste servidor. Marque o destino no mapa.'],
  [/^Address search is busy/, 'Há muitas buscas ao mesmo tempo. Tente de novo em alguns segundos.'],
  [/^Address search did not respond$/, 'A busca de endereço não respondeu. Tente de novo ou marque o destino no mapa.'],
  [/^The demonstration reached its limit for today/, 'A demonstração chegou ao limite de hoje. Os dados são refeitos amanhã.'],
  [/^This tracking link does not exist or has expired/, 'Este link não existe ou já expirou.'],
  [/^No delivery of the demonstration is on its way now/, 'Nenhuma entrega da demonstração está a caminho agora. Entre como operador e planeje uma rota.'],
  [/^One or more fields are invalid$/, 'Confira os campos'],
];

export function translateMessage(message: string): string {
  for (const [pattern, translation] of translations) {
    const match = pattern.exec(message);
    // Troca a frase inteira: o padrão pode cobrir só o começo, e o resto continuaria em inglês.
    if (match) return translation.replace(/\$(\d)/g, (_, group) => match[Number(group)]);
  }
  return message;
}
