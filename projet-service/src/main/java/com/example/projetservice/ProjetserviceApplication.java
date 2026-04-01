package com.example.projetservice;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.openfeign.EnableFeignClients;

@SpringBootApplication
@EnableFeignClients
public class ProjetserviceApplication {

	public static void main(String[] args) {
		SpringApplication.run(ProjetserviceApplication.class, args);
	}

}
