package com.wmsalves.routeops.identity.infrastructure.persistence;

import com.wmsalves.routeops.identity.application.UserRepository;
import com.wmsalves.routeops.identity.domain.exception.EmailAlreadyInUseException;
import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.identity.domain.model.User;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
class PostgresUserRepository implements UserRepository {

    private final SpringDataUserRepository repository;

    PostgresUserRepository(SpringDataUserRepository repository) {
        this.repository = repository;
    }

    @Override
    public User save(User user) {
        try {
            return UserPersistenceMapper.toDomain(repository.saveAndFlush(UserPersistenceMapper.toEntity(user)));
        } catch (DataIntegrityViolationException exception) {
            // Dois cadastros simultâneos podem passar pela verificação prévia; o índice único decide.
            throw new EmailAlreadyInUseException(user.getEmail());
        }
    }

    @Override
    public Optional<User> findById(UUID id) {
        return repository.findById(id).map(UserPersistenceMapper::toDomain);
    }

    @Override
    public Optional<User> findByEmail(String normalizedEmail) {
        return repository.findByEmail(normalizedEmail).map(UserPersistenceMapper::toDomain);
    }

    @Override
    public boolean existsByEmail(String normalizedEmail) {
        return repository.existsByEmail(normalizedEmail);
    }

    @Override
    public Page<User> findAll(Role role, Pageable pageable) {
        Page<UserEntity> page = role == null ? repository.findAll(pageable) : repository.findByRole(role, pageable);
        return page.map(UserPersistenceMapper::toDomain);
    }

    @Override
    public boolean hasAnyUser() {
        return repository.count() > 0;
    }
}
