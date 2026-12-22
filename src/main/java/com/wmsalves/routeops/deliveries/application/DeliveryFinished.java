package com.wmsalves.routeops.deliveries.application;

import com.wmsalves.routeops.deliveries.domain.model.Delivery;

/** Publicado quando uma entrega é concluída, falha ou é cancelada, ainda dentro da transação. */
public record DeliveryFinished(Delivery delivery) {
}
