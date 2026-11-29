package com.findmyjob.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.*;

@Documented
@Constraint(validatedBy = LinkedInUrlValidator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER })
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidLinkedInUrl {
    String message() default "LinkedIn URL must use HTTPS, belong to linkedin.com, and include a valid /in/ profile path";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
