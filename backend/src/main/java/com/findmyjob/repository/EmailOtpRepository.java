package com.findmyjob.repository;

import com.findmyjob.model.EmailOtp;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Optional;

public interface EmailOtpRepository extends MongoRepository<EmailOtp, String> {
    Optional<EmailOtp> findByEmailNormalizedAndPurpose(String emailNormalized, String purpose);
    void deleteByEmailNormalizedAndPurpose(String emailNormalized, String purpose);
}
