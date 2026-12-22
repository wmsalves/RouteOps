package com.wmsalves.routeops.deliveries.application;

import com.wmsalves.routeops.deliveries.domain.exception.DeliveryActionNotAllowedException;
import com.wmsalves.routeops.deliveries.domain.exception.DeliveryNotEditableException;
import com.wmsalves.routeops.deliveries.domain.exception.DeliveryNotFoundException;
import com.wmsalves.routeops.deliveries.domain.exception.DeliveryVersionConflictException;
import com.wmsalves.routeops.deliveries.domain.model.Delivery;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryDetails;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryPriority;
import com.wmsalves.routeops.deliveries.domain.model.DeliveryStatus;
import com.wmsalves.routeops.deliveries.domain.model.FailureReason;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DeliveryServiceTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-01-10T10:00:00Z"), ZoneOffset.UTC);
    private static final UUID ID = UUID.randomUUID();
    private static final UUID DRIVER_USER_ID = UUID.randomUUID();

    private FakeDeliveryRepository repository;
    private final List<Object> events = new ArrayList<>();
    private DeliveryService service;

    @BeforeEach
    void setUp() {
        repository = new FakeDeliveryRepository();
        service = new DeliveryService(repository, userId -> userId.equals(DRIVER_USER_ID) ? Set.of(ID) : Set.of(),
                events::add, CLOCK);
    }

    @Test
    void shouldUpdateWhenVersionMatches() {
        repository.store(deliveryAt(DeliveryStatus.CREATED, 3L));

        Delivery updated = service.update(ID, updateCommand(3L));

        assertThat(updated.getDetails().description()).isEqualTo("Updated supplies");
        assertThat(updated.getDetails().priority()).isEqualTo(DeliveryPriority.LOW);
        assertThat(repository.saveCount).isEqualTo(1);
    }

    @Test
    void shouldRejectUpdateWithStaleVersionWithoutSaving() {
        repository.store(deliveryAt(DeliveryStatus.CREATED, 3L));

        assertThatThrownBy(() -> service.update(ID, updateCommand(2L)))
                .isInstanceOf(DeliveryVersionConflictException.class)
                .hasMessage("Delivery %s is at version 3, but the request expected version 2".formatted(ID));
        assertThat(repository.saveCount).isZero();
    }

    @Test
    void shouldRejectUpdateOfDeliveryInTransitWithoutSaving() {
        repository.store(deliveryAt(DeliveryStatus.IN_TRANSIT, 3L));

        assertThatThrownBy(() -> service.update(ID, updateCommand(3L)))
                .isInstanceOf(DeliveryNotEditableException.class);
        assertThat(repository.saveCount).isZero();
    }

    @Test
    void shouldFailUpdateOfUnknownDelivery() {
        assertThatThrownBy(() -> service.update(ID, updateCommand(0L)))
                .isInstanceOf(DeliveryNotFoundException.class);
    }

    @Test
    void shouldPassFilterToRepository() {
        DeliveryFilter filter = new DeliveryFilter(DeliveryStatus.PLANNED, DeliveryPriority.HIGH);

        service.list(filter, PageRequest.of(0, 10), DeliveryAccess.unrestricted());

        assertThat(repository.lastFilter).isEqualTo(filter);
    }

    @Test
    void shouldRestrictDriverListingToAssignedDeliveriesAndKeepOtherCriteria() {
        DeliveryFilter filter = new DeliveryFilter(DeliveryStatus.PLANNED, DeliveryPriority.HIGH);

        service.list(filter, PageRequest.of(0, 10), DeliveryAccess.restrictedTo(DRIVER_USER_ID));

        assertThat(repository.lastFilter.ids()).containsExactly(ID);
        assertThat(repository.lastFilter.status()).isEqualTo(DeliveryStatus.PLANNED);
        assertThat(repository.lastFilter.priority()).isEqualTo(DeliveryPriority.HIGH);
    }

    @Test
    void shouldRestrictDriverWithoutAssignmentsToAnEmptySet() {
        service.list(new DeliveryFilter(null, null), PageRequest.of(0, 10),
                DeliveryAccess.restrictedTo(UUID.randomUUID()));

        assertThat(repository.lastFilter.ids()).isEmpty();
    }

    @Test
    void shouldLetDriverReachOnlyAssignedDelivery() {
        repository.store(deliveryAt(DeliveryStatus.PLANNED, 1L));
        DeliveryAccess assigned = DeliveryAccess.restrictedTo(DRIVER_USER_ID);
        DeliveryAccess unassigned = DeliveryAccess.restrictedTo(UUID.randomUUID());

        assertThat(service.get(ID, assigned).getId()).isEqualTo(ID);
        assertThat(service.changeStatus(ID, DeliveryStatus.IN_TRANSIT, assigned).getStatus())
                .isEqualTo(DeliveryStatus.IN_TRANSIT);
        assertThatThrownBy(() -> service.get(ID, unassigned)).isInstanceOf(DeliveryNotFoundException.class);
        assertThatThrownBy(() -> service.changeStatus(ID, DeliveryStatus.DELIVERED, unassigned))
                .isInstanceOf(DeliveryNotFoundException.class);
        assertThat(repository.saveCount).isEqualTo(1);
    }

    @Test
    void shouldPlanOnlyThroughARoutePlan() {
        repository.store(deliveryAt(DeliveryStatus.CREATED, 0L));

        assertThatThrownBy(() -> service.changeStatus(ID, DeliveryStatus.PLANNED, DeliveryAccess.unrestricted()))
                .isInstanceOf(DeliveryActionNotAllowedException.class);
        assertThat(repository.saveCount).isZero();
        assertThat(service.plan(ID).getStatus()).isEqualTo(DeliveryStatus.PLANNED);
        assertThat(events).isEmpty();
    }

    @Test
    void shouldCompleteOnlyWithAProof() {
        repository.store(deliveryAt(DeliveryStatus.IN_TRANSIT, 2L));

        assertThatThrownBy(() -> service.changeStatus(ID, DeliveryStatus.DELIVERED, DeliveryAccess.unrestricted()))
                .isInstanceOf(DeliveryActionNotAllowedException.class);
        assertThatThrownBy(() -> service.deliver(ID, "Helena", null, DeliveryAccess.restrictedTo(UUID.randomUUID())))
                .isInstanceOf(DeliveryNotFoundException.class);
        assertThat(repository.saveCount).isZero();

        Delivery delivered = service.deliver(ID, "Helena", null, DeliveryAccess.restrictedTo(DRIVER_USER_ID));
        assertThat(delivered.getStatus()).isEqualTo(DeliveryStatus.DELIVERED);
        assertThat(delivered.getProof().receivedBy()).isEqualTo("Helena");
    }

    @Test
    void shouldSaveBothTheFailedDeliveryAndItsNewAttempt() {
        repository.store(deliveryAt(DeliveryStatus.IN_TRANSIT, 2L));
        service.fail(ID, FailureReason.REFUSED, DeliveryAccess.unrestricted());

        Delivery retry = service.reschedule(ID);

        assertThat(retry.getStatus()).isEqualTo(DeliveryStatus.CREATED);
        assertThat(service.get(ID, DeliveryAccess.unrestricted()).getRescheduledAs()).isEqualTo(retry.getId());
        assertThat(repository.saveCount).isEqualTo(3);
        // Reagendar grava de novo a entrega que falhou, mas ela não falhou duas vezes.
        assertThat(events).hasSize(1).allMatch(DeliveryFinished.class::isInstance);
    }

    @Test
    void shouldReturnDeliveriesInTheRequestedOrder() {
        Delivery other = Delivery.create(details("Other", DeliveryPriority.LOW), CLOCK);
        repository.store(deliveryAt(DeliveryStatus.CREATED, 0L));
        repository.store(other);

        assertThat(service.getAll(List.of(other.getId(), ID)).stream().map(Delivery::getId).toList())
                .containsExactly(other.getId(), ID);
        assertThatThrownBy(() -> service.getAll(List.of(UUID.randomUUID())))
                .isInstanceOf(DeliveryNotFoundException.class);
    }

    private static Delivery deliveryAt(DeliveryStatus status, long version) {
        Instant now = CLOCK.instant();
        return Delivery.reconstitute(ID, details("Medical supplies", DeliveryPriority.HIGH), status, null, null, null, now,
                now, version);
    }

    private static UpdateDeliveryCommand updateCommand(long expectedVersion) {
        return new UpdateDeliveryCommand(details("Updated supplies", DeliveryPriority.LOW), expectedVersion);
    }

    private static DeliveryDetails details(String description, DeliveryPriority priority) {
        return new DeliveryDetails(description, "2 Delivery Avenue", new BigDecimal("-19.920000"),
                new BigDecimal("-43.922000"), priority, 120, LocalTime.of(8, 0), LocalTime.of(11, 0));
    }

    private static final class FakeDeliveryRepository implements DeliveryRepository {

        private final Map<UUID, Delivery> deliveries = new HashMap<>();
        private int saveCount;
        private DeliveryFilter lastFilter;

        void store(Delivery delivery) {
            deliveries.put(delivery.getId(), delivery);
        }

        @Override
        public Delivery save(Delivery delivery) {
            saveCount++;
            store(delivery);
            return delivery;
        }

        @Override
        public Optional<Delivery> findById(UUID id) {
            return Optional.ofNullable(deliveries.get(id));
        }

        @Override
        public List<Delivery> findAllById(Collection<UUID> ids) {
            return deliveries.values().stream().filter(delivery -> ids.contains(delivery.getId())).toList();
        }

        @Override
        public Page<Delivery> findAll(DeliveryFilter filter, Pageable pageable) {
            lastFilter = filter;
            return new PageImpl<>(List.copyOf(deliveries.values()), pageable, deliveries.size());
        }
    }
}
