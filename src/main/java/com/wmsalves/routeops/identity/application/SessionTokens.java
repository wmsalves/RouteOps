package com.wmsalves.routeops.identity.application;

import java.time.Duration;

/**
 * @param renewalToken nulo quando o navegador já recebeu o novo código em outra resposta
 * @param renewalExpiresIn tempo até o código de renovação perder a validade
 */
public record SessionTokens(IssuedToken access, String renewalToken, Duration renewalExpiresIn) {
}
