package com.wmsalves.routeops.identity.infrastructure.persistence;

import com.wmsalves.routeops.identity.domain.model.User;

final class UserPersistenceMapper {

    private UserPersistenceMapper() {
    }

    static UserEntity toEntity(User user) {
        UserEntity entity = new UserEntity();
        entity.id = user.getId();
        entity.email = user.getEmail();
        entity.passwordHash = user.getPasswordHash();
        entity.role = user.getRole();
        entity.active = user.isActive();
        entity.createdAt = user.getCreatedAt();
        return entity;
    }

    static User toDomain(UserEntity entity) {
        return User.reconstitute(entity.id, entity.email, entity.passwordHash, entity.role, entity.active,
                entity.createdAt);
    }
}
