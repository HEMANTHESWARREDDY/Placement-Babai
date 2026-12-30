package com.findmyjob.repository;

import com.findmyjob.model.User;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends MongoRepository<User, String> {
    boolean existsByUsernameNormalized(String usernameNormalized);
    boolean existsByUsernameIgnoreCase(String username);

    boolean existsByEmailNormalized(String emailNormalized);
    boolean existsByEmailIgnoreCase(String email);

    boolean existsByPhoneNormalized(String phoneNormalized);
    boolean existsByPhoneNumber(String phoneNumber);

    Optional<User> findFirstByUsernameNormalized(String usernameNormalized);
    Optional<User> findFirstByUsernameIgnoreCase(String username);

    Optional<User> findFirstByEmailNormalized(String emailNormalized);
    Optional<User> findFirstByEmailIgnoreCase(String email);

    List<User> findTop3ByActiveTrueAndEmailVerifiedTrueOrderByXpDescCreatedAtAsc();
    List<User> findTop3ByActiveTrueAndEmailVerifiedTrueAndDailyXpDateOrderByDailyXpDescXpDescCreatedAtAsc(String dailyXpDate);

    long countByActiveTrueAndEmailVerifiedTrue();
    long countByActiveTrueAndEmailVerifiedTrueAndCreatedAtAfter(java.time.LocalDateTime date);
    long countByActiveTrueAndEmailVerifiedTrueAndCreatedAtBetween(java.time.LocalDateTime start, java.time.LocalDateTime end);
}
