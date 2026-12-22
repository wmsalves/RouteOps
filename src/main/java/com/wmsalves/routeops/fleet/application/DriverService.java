package com.wmsalves.routeops.fleet.application;

import com.wmsalves.routeops.fleet.domain.exception.DriverAlreadyRegisteredException;
import com.wmsalves.routeops.fleet.domain.exception.DriverNotFoundException;
import com.wmsalves.routeops.fleet.domain.exception.InvalidDriverUserException;
import com.wmsalves.routeops.fleet.domain.model.Driver;
import com.wmsalves.routeops.identity.application.UserService;
import com.wmsalves.routeops.identity.domain.model.Role;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.Optional;
import java.util.UUID;

@Service
public class DriverService {

    private final DriverRepository repository;
    private final UserService userService;
    private final Clock clock;

    public DriverService(DriverRepository repository, UserService userService, Clock clock) {
        this.repository = repository;
        this.userService = userService;
        this.clock = clock;
    }

    @Transactional
    public Driver create(UUID userId, String name, String licenseNumber) {
        boolean userIsDriver = userService.find(userId)
                .filter(user -> user.getRole() == Role.DRIVER)
                .isPresent();
        if (!userIsDriver) {
            throw new InvalidDriverUserException(userId);
        }
        if (repository.existsByUserIdOrLicenseNumber(userId, Driver.normalizeLicenseNumber(licenseNumber))) {
            throw new DriverAlreadyRegisteredException();
        }
        return repository.save(Driver.create(userId, name, licenseNumber, clock));
    }

    @Transactional(readOnly = true)
    public Driver get(UUID id) {
        return repository.findById(id).orElseThrow(() -> new DriverNotFoundException(id));
    }

    /** Segura o motorista até o fim da transação, para dois planos não o reservarem ao mesmo tempo. */
    @Transactional
    public Driver getForPlanning(UUID id) {
        return repository.findByIdForUpdate(id).orElseThrow(() -> new DriverNotFoundException(id));
    }

    @Transactional(readOnly = true)
    public Optional<Driver> findByUserId(UUID userId) {
        return repository.findByUserId(userId);
    }

    @Transactional(readOnly = true)
    public Page<Driver> list(Pageable pageable) {
        return repository.findAll(pageable);
    }
}
