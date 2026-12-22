package com.wmsalves.routeops.deliveries.domain.model;

import com.wmsalves.routeops.deliveries.domain.exception.DeliveryActionNotAllowedException;
import com.wmsalves.routeops.deliveries.domain.exception.DeliveryNotEditableException;
import com.wmsalves.routeops.deliveries.domain.exception.InvalidDeliveryStatusTransitionException;

import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

public class Delivery {

    /** Encerrar uma entrega exige mais do que a situação: um comprovante em deliver ou um motivo em fail. */
    private static final Map<DeliveryStatus, Set<DeliveryStatus>> ALLOWED_TRANSITIONS = Map.of(
            DeliveryStatus.CREATED, Set.of(DeliveryStatus.PLANNED),
            DeliveryStatus.PLANNED, Set.of(DeliveryStatus.IN_TRANSIT),
            DeliveryStatus.IN_TRANSIT, Set.of(),
            DeliveryStatus.DELIVERED, Set.of(),
            DeliveryStatus.FAILED, Set.of(),
            DeliveryStatus.CANCELLED, Set.of()
    );

    private final UUID id;
    private DeliveryDetails details;
    private DeliveryStatus status;
    /** Presente apenas em uma entrega com insucesso. */
    private FailureReason failureReason;
    /** Id da nova tentativa, presente depois que uma entrega com insucesso é reagendada. */
    private UUID rescheduledAs;
    /** Presente apenas em uma entrega recebida; falta nas encerradas antes de o comprovante existir. */
    private ProofOfDelivery proof;
    private final Instant createdAt;
    private Instant updatedAt;
    /** Definida pela persistência; fica nula até a entrega ser salva pela primeira vez. */
    private final Long version;

    private Delivery(UUID id, DeliveryDetails details, DeliveryStatus status, FailureReason failureReason,
                     UUID rescheduledAs, ProofOfDelivery proof, Instant createdAt, Instant updatedAt, Long version) {
        this.id = Objects.requireNonNull(id);
        this.details = Objects.requireNonNull(details);
        this.status = Objects.requireNonNull(status);
        this.failureReason = failureReason;
        this.rescheduledAs = rescheduledAs;
        this.proof = proof;
        this.createdAt = Objects.requireNonNull(createdAt);
        this.updatedAt = Objects.requireNonNull(updatedAt);
        this.version = version;
    }

    public static Delivery create(DeliveryDetails details, Clock clock) {
        Instant now = clock.instant();
        return new Delivery(UUID.randomUUID(), details, DeliveryStatus.CREATED, null, null, null, now, now, null);
    }

    public static Delivery reconstitute(UUID id, DeliveryDetails details, DeliveryStatus status,
                                        FailureReason failureReason, UUID rescheduledAs, ProofOfDelivery proof,
                                        Instant createdAt, Instant updatedAt, Long version) {
        return new Delivery(id, details, status, failureReason, rescheduledAs, proof, createdAt, updatedAt, version);
    }

    /**
     * Só é editável antes de entrar em um plano: peso, endereço e janela já foram usados para validar a carga e
     * calcular os horários do plano, que ficariam incorretos.
     */
    public void updateDetails(DeliveryDetails details, Clock clock) {
        if (status != DeliveryStatus.CREATED) {
            throw new DeliveryNotEditableException(status);
        }
        this.details = Objects.requireNonNull(details);
        updatedAt = clock.instant();
    }

    public void changeStatus(DeliveryStatus targetStatus, Clock clock) {
        Objects.requireNonNull(targetStatus);
        if (!ALLOWED_TRANSITIONS.get(status).contains(targetStatus)) {
            throw new InvalidDeliveryStatusTransitionException(status, targetStatus);
        }
        moveTo(targetStatus, clock);
    }

    public void deliver(ProofOfDelivery proof, Clock clock) {
        Objects.requireNonNull(proof);
        if (status != DeliveryStatus.IN_TRANSIT) {
            throw new InvalidDeliveryStatusTransitionException(status, DeliveryStatus.DELIVERED);
        }
        this.proof = proof;
        moveTo(DeliveryStatus.DELIVERED, clock);
    }

    public void fail(FailureReason reason, Clock clock) {
        Objects.requireNonNull(reason);
        if (status != DeliveryStatus.IN_TRANSIT) {
            throw new InvalidDeliveryStatusTransitionException(status, DeliveryStatus.FAILED);
        }
        failureReason = reason;
        moveTo(DeliveryStatus.FAILED, clock);
    }

    /** Cria a nova tentativa. Esta entrega continua com insucesso, para o plano em que falhou não perder o histórico. */
    public Delivery reschedule(Clock clock) {
        if (status != DeliveryStatus.FAILED) {
            throw new DeliveryActionNotAllowedException("Only a failed delivery can be rescheduled");
        }
        if (rescheduledAs != null) {
            throw new DeliveryActionNotAllowedException("This delivery was already rescheduled");
        }
        Delivery retry = create(details, clock);
        rescheduledAs = retry.id;
        updatedAt = clock.instant();
        return retry;
    }

    public void cancel(Clock clock) {
        if (status.isFinished()) {
            throw new InvalidDeliveryStatusTransitionException(status, DeliveryStatus.CANCELLED);
        }
        moveTo(DeliveryStatus.CANCELLED, clock);
    }

    /** Devolve a entrega à fila quando o plano dela é cancelado, única volta permitida no ciclo de vida. */
    public void release(Clock clock) {
        if (status != DeliveryStatus.PLANNED) {
            throw new InvalidDeliveryStatusTransitionException(status, DeliveryStatus.CREATED);
        }
        moveTo(DeliveryStatus.CREATED, clock);
    }

    private void moveTo(DeliveryStatus targetStatus, Clock clock) {
        status = targetStatus;
        updatedAt = clock.instant();
    }

    public UUID getId() { return id; }
    public DeliveryDetails getDetails() { return details; }
    public DeliveryStatus getStatus() { return status; }
    public FailureReason getFailureReason() { return failureReason; }
    public UUID getRescheduledAs() { return rescheduledAs; }
    public ProofOfDelivery getProof() { return proof; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Long getVersion() { return version; }
}
