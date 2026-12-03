package com.school.healthroom.domain.healthlog.service;

import com.school.healthroom.domain.healthlog.dto.HealthLogDto;
import com.school.healthroom.domain.healthlog.entity.HealthLog;
import com.school.healthroom.domain.healthlog.entity.HealthLogMedicine;
import com.school.healthroom.domain.healthlog.repository.HealthLogRepository;
import com.school.healthroom.domain.medicine.entity.MedicineLedger;
import com.school.healthroom.domain.medicine.repository.MedicineLedgerRepository;
import com.school.healthroom.global.error.CustomException;
import com.school.healthroom.global.error.ErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class HealthLogService {

    private static final int MAX_PAGE_SIZE = 1000;

    private final HealthLogRepository healthLogRepository;
    private final MedicineLedgerRepository medicineLedgerRepository;

    public HealthLogDto.PageResponse getHealthLogs(LocalDate startDate, LocalDate endDate,
                                                   Integer grade, Integer classNo,
                                                   String symptomCode, String keyword,
                                                   int page, int size) {
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        Pageable pageable = PageRequest.of(Math.max(page, 0), safeSize);
        Page<HealthLog> result = healthLogRepository.searchPage(
                startDate, endDate, grade, classNo, symptomCode, keyword, pageable
        );
        return HealthLogDto.PageResponse.from(result);
    }

    public HealthLogDto.Response getHealthLog(Long id) {
        HealthLog healthLog = healthLogRepository.findById(id)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "보건일지를 찾을 수 없습니다."));
        return HealthLogDto.Response.from(healthLog);
    }

    @Transactional
    public HealthLogDto.Response createHealthLog(HealthLogDto.SaveRequest request) {
        LocalTime visitTime = request.getVisitTime() != null ? request.getVisitTime() : LocalTime.now();

        HealthLog healthLog = HealthLog.builder()
                .visitDate(request.getVisitDate())
                .visitTime(visitTime)
                .grade(request.getGrade())
                .classNo(request.getClassNo())
                .studentNo(request.getStudentNo())
                .studentName(request.getStudentName())
                .gender(request.getGender())
                .symptomCode(request.getSymptomCode())
                .symptomDetail(request.getSymptomDetail())
                .treatmentCode(request.getTreatmentCode())
                .treatmentDetail(request.getTreatmentDetail())
                .sourceType("ADMIN")
                .memo(request.getMemo())
                .build();

        if (request.getMedicines() != null) {
            for (HealthLogDto.MedicineItemRequest item : request.getMedicines()) {
                healthLog.addMedicine(HealthLogMedicine.builder()
                        .medicineCode(item.getMedicineCode())
                        .medicineName(item.getMedicineName())
                        .quantity(item.getQuantity())
                        .build());
            }
        }

        HealthLog saved = healthLogRepository.save(healthLog);

        if (request.getMedicines() != null) {
            for (HealthLogDto.MedicineItemRequest item : request.getMedicines()) {
                recordStockOut(
                        saved.getVisitDate(),
                        item.getMedicineCode(),
                        item.getMedicineName(),
                        item.getQuantity(),
                        saved.getId(),
                        "보건일지 투약 출고 (" + saved.getStudentName() + ")"
                );
            }
        }

        return HealthLogDto.Response.from(saved);
    }

    @Transactional
    public HealthLogDto.Response updateHealthLog(Long id, HealthLogDto.SaveRequest request) {
        HealthLog healthLog = healthLogRepository.findById(id)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "보건일지를 찾을 수 없습니다."));

        List<HealthLogMedicine> oldMedicines = healthLog.getMedicines() != null
                ? healthLog.getMedicines()
                : Collections.emptyList();
        List<HealthLogDto.MedicineItemRequest> newMedicines = request.getMedicines() != null
                ? request.getMedicines()
                : Collections.emptyList();
        boolean medicinesChanged = !isSameMedicineList(oldMedicines, newMedicines);

        // 1. 투약 약품 목록이 실제로 변경된 경우에만 기존 출고량을 IN(수정원복) 처리
        if (medicinesChanged && !oldMedicines.isEmpty()) {
            for (HealthLogMedicine oldMed : oldMedicines) {
                recordStockIn(
                        request.getVisitDate(),
                        oldMed.getMedicineCode(),
                        oldMed.getMedicineName(),
                        oldMed.getQuantity(),
                        healthLog.getId(),
                        "보건일지 수정에 따른 재고 원복 (" + healthLog.getStudentName() + ")"
                );
            }
        }

        // 2. 일지 기본 정보 및 약품 목록 갱신
        LocalTime visitTime = request.getVisitTime() != null ? request.getVisitTime() : healthLog.getVisitTime();
        healthLog.update(
                request.getVisitDate(),
                visitTime,
                request.getGrade(),
                request.getClassNo(),
                request.getStudentNo(),
                request.getStudentName(),
                request.getGender(),
                request.getSymptomCode(),
                request.getSymptomDetail(),
                request.getTreatmentCode(),
                request.getTreatmentDetail(),
                request.getMemo()
        );

        if (medicinesChanged) {
            healthLog.clearMedicines();
            for (HealthLogDto.MedicineItemRequest item : newMedicines) {
                healthLog.addMedicine(HealthLogMedicine.builder()
                        .medicineCode(item.getMedicineCode())
                        .medicineName(item.getMedicineName())
                        .quantity(item.getQuantity())
                        .build());
            }

            // 3. 변경된 약품 목록 기준으로 재출고 기록
            for (HealthLogDto.MedicineItemRequest item : newMedicines) {
                recordStockOut(
                        healthLog.getVisitDate(),
                        item.getMedicineCode(),
                        item.getMedicineName(),
                        item.getQuantity(),
                        healthLog.getId(),
                        "보건일지 수정 재출고 (" + healthLog.getStudentName() + ")"
                );
            }
        }

        return HealthLogDto.Response.from(healthLog);
    }

    private boolean isSameMedicineList(List<HealthLogMedicine> oldList, List<HealthLogDto.MedicineItemRequest> newList) {
        if (oldList.size() != newList.size()) {
            return false;
        }
        for (int i = 0; i < oldList.size(); i++) {
            HealthLogMedicine o = oldList.get(i);
            HealthLogDto.MedicineItemRequest n = newList.get(i);
            if (!Objects.equals(o.getMedicineCode(), n.getMedicineCode())
                    || !Objects.equals(o.getMedicineName(), n.getMedicineName())
                    || !Objects.equals(o.getQuantity(), n.getQuantity())) {
                return false;
            }
        }
        return true;
    }

    @Transactional
    public void deleteHealthLog(Long id) {
        HealthLog healthLog = healthLogRepository.findById(id)
                .orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "보건일지를 찾을 수 없습니다."));

        if (healthLog.getMedicines() != null && !healthLog.getMedicines().isEmpty()) {
            for (HealthLogMedicine oldMed : healthLog.getMedicines()) {
                recordStockIn(
                        LocalDate.now(),
                        oldMed.getMedicineCode(),
                        oldMed.getMedicineName(),
                        oldMed.getQuantity(),
                        healthLog.getId(),
                        "보건일지 삭제에 따른 재고 원복 (" + healthLog.getStudentName() + ")"
                );
            }
        }

        healthLogRepository.delete(healthLog);
    }

    @Transactional
    public int changeDate(HealthLogDto.ChangeDateRequest request) {
        Set<Long> distinctIds = new LinkedHashSet<>(request.getIds());
        List<HealthLog> logs = healthLogRepository.findAllById(distinctIds);
        if (logs.size() != distinctIds.size()) {
            throw new CustomException(ErrorCode.NOT_FOUND, "존재하지 않는 보건일지가 포함되어 있습니다.");
        }
        for (HealthLog log : logs) {
            log.changeVisitDate(request.getTargetDate());
        }
        return logs.size();
    }

    public List<HealthLogDto.Response> getHealthLogsForPrint(LocalDate startDate, LocalDate endDate, Integer grade) {
        return healthLogRepository.searchForPrint(startDate, endDate, grade)
                .stream()
                .map(HealthLogDto.Response::from)
                .toList();
    }

    private int getCurrentStock(String medicineCode) {
        return medicineLedgerRepository.findFirstByMedicineCodeOrderByIdDesc(medicineCode)
                .map(MedicineLedger::getStockQuantity)
                .orElse(0);
    }

    private void recordStockOut(LocalDate ledgerDate, String medicineCode, String medicineName,
                                int quantity, Long refId, String remark) {
        int currentStock = getCurrentStock(medicineCode);
        if (currentStock < quantity) {
            throw new CustomException(
                    ErrorCode.INSUFFICIENT_STOCK,
                    String.format("약품 [%s]의 재고가 부족합니다. (현재 재고: %d, 요청 수량: %d)", medicineName, currentStock, quantity)
            );
        }

        MedicineLedger ledger = MedicineLedger.builder()
                .ledgerDate(ledgerDate)
                .medicineCode(medicineCode)
                .medicineName(medicineName)
                .ioType("OUT")
                .inQuantity(0)
                .outQuantity(quantity)
                .stockQuantity(currentStock - quantity)
                .refId(refId)
                .remark(remark)
                .build();
        medicineLedgerRepository.save(ledger);
    }

    private void recordStockIn(LocalDate ledgerDate, String medicineCode, String medicineName,
                               int quantity, Long refId, String remark) {
        int currentStock = getCurrentStock(medicineCode);
        MedicineLedger ledger = MedicineLedger.builder()
                .ledgerDate(ledgerDate)
                .medicineCode(medicineCode)
                .medicineName(medicineName)
                .ioType("IN")
                .inQuantity(quantity)
                .outQuantity(0)
                .stockQuantity(currentStock + quantity)
                .refId(refId)
                .remark(remark)
                .build();
        medicineLedgerRepository.save(ledger);
    }
}
