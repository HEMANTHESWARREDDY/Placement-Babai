package com.findmyjob.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import java.time.LocalDateTime;

@Document(collection = "job_applies")
public class JobApply {

    @Id
    private String id;

    private String jobId;
    private String userId;
    private String jobTitle;
    private String companyName;
    private String location;
    private String applyLink;
    private LocalDateTime appliedAt;

    public JobApply() {
    }

    public JobApply(String jobId, LocalDateTime appliedAt) {
        this.jobId = jobId;
        this.appliedAt = appliedAt;
    }

    public JobApply(String jobId, String userId, String jobTitle, String companyName, String location, String applyLink, LocalDateTime appliedAt) {
        this.jobId = jobId;
        this.userId = userId;
        this.jobTitle = jobTitle;
        this.companyName = companyName;
        this.location = location;
        this.applyLink = applyLink;
        this.appliedAt = appliedAt;
    }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getJobTitle() { return jobTitle; }
    public void setJobTitle(String jobTitle) { this.jobTitle = jobTitle; }
    public String getCompanyName() { return companyName; }
    public void setCompanyName(String companyName) { this.companyName = companyName; }
    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }
    public String getApplyLink() { return applyLink; }
    public void setApplyLink(String applyLink) { this.applyLink = applyLink; }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getJobId() {
        return jobId;
    }

    public void setJobId(String jobId) {
        this.jobId = jobId;
    }

    public LocalDateTime getAppliedAt() {
        return appliedAt;
    }

    public void setAppliedAt(LocalDateTime appliedAt) {
        this.appliedAt = appliedAt;
    }
}
