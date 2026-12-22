package com.wmsalves.routeops.tracking.application;

import com.wmsalves.routeops.deliveries.application.DeliveryAccess;
import com.wmsalves.routeops.deliveries.application.DeliveryService;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.planning.application.PlanningSettings;
import com.wmsalves.routeops.planning.application.RoutePlanRepository;
import com.wmsalves.routeops.planning.domain.model.RoutePlan;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

@Service
public class TrackingService {

    static final Duration KEPT_AFTER_FINISHED = Duration.ofDays(7);

    /** 128 bits: tentar códigos ao acaso não leva a nenhuma entrega. */
    private static final int CODE_BYTES = 16;

    private final TrackingLinkRepository links;
    private final DeliveryService deliveryService;
    private final RoutePlanRepository routePlans;
    private final PlanningSettings settings;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public TrackingService(TrackingLinkRepository links, DeliveryService deliveryService,
                           RoutePlanRepository routePlans, PlanningSettings settings, Clock clock) {
        this.links = links;
        this.deliveryService = deliveryService;
        this.routePlans = routePlans;
        this.settings = settings;
        this.clock = clock;
    }

    /** Pedir de novo devolve o mesmo código, para o link já enviado continuar sendo o único. */
    @Transactional
    public String linkFor(UUID deliveryId) {
        deliveryService.get(deliveryId, DeliveryAccess.unrestricted());
        byte[] bytes = new byte[CODE_BYTES];
        random.nextBytes(bytes);
        return links.findOrCreate(deliveryId, Base64.getUrlEncoder().withoutPadding().encodeToString(bytes),
                clock.instant());
    }

    @Transactional(readOnly = true)
    public TrackingView track(String code) {
        UUID linkedId = links.findDeliveryId(code).orElseThrow(TrackingLinkNotFoundException::new);
        Delivery delivery = deliveryService.get(linkedId, DeliveryAccess.unrestricted());
        // Quem recebeu o link quer saber da encomenda, não da tentativa que falhou.
        while (delivery.getRescheduledAs() != null) {
            delivery = deliveryService.get(delivery.getRescheduledAs(), DeliveryAccess.unrestricted());
        }
        if (delivery.getStatus().isFinished()
                && clock.instant().isAfter(delivery.getUpdatedAt().plus(KEPT_AFTER_FINISHED))) {
            throw new TrackingLinkNotFoundException();
        }
        RoutePlan plan = delivery.getStatus().isFinished() ? null
                : routePlans.findActiveByDeliveryId(delivery.getId()).orElse(null);
        return TrackingView.of(delivery, plan, plan == null ? 0 : openStopsBefore(delivery.getId(), plan),
                !delivery.getId().equals(linkedId), LocalDateTime.ofInstant(clock.instant(), settings.timeZone()));
    }

    private int openStopsBefore(UUID deliveryId, RoutePlan plan) {
        List<UUID> order = plan.getDeliveryIds();
        return (int) deliveryService.getAll(order.subList(0, order.indexOf(deliveryId))).stream()
                .filter(delivery -> !delivery.getStatus().isFinished())
                .count();
    }
}
