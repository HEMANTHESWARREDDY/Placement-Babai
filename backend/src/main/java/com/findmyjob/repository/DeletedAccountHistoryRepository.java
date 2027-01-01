package com.findmyjob.repository;

import com.findmyjob.model.DeletedAccountHistory;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DeletedAccountHistoryRepository extends MongoRepository<DeletedAccountHistory, String> {
    List<DeletedAccountHistory> findAllByOrderByDeletedAtDesc();
}
