// attendanceManager/attendanceManager.js
import { LightningElement, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex } from '@salesforce/apex';

import getCourses
    from '@salesforce/apex/AttendanceController.getCourses';
import getStudentsByCourse
    from '@salesforce/apex/AttendanceController.getStudentsByCourse';
import markAttendance
    from '@salesforce/apex/AttendanceController.markAttendance';
import getAttendanceRecords
    from '@salesforce/apex/AttendanceController.getAttendanceRecords';
import getCourseSummaries
    from '@salesforce/apex/AttendanceController.getCourseSummaries';

// ── DataTable column definitions ──────────────────────────
const COLUMNS = [
    {
        label: 'Date',
        fieldName: 'Date__c',
        type: 'date',
        sortable: true,
        typeAttributes: {
            year: 'numeric',
            month: 'short',
            day: '2-digit'
        }
    },
    {
        label: 'Student',
        fieldName: 'studentName',
        type: 'text',
        sortable: true
    },
    {
        label: 'Status',
        fieldName: 'Status__c',
        type: 'text',
        sortable: true,
        cellAttributes: {
            class: { fieldName: 'statusClass' }
        }
    }
];

export default class AttendanceManager extends LightningElement {

    // ── Tracked state ──────────────────────────────────────
    @track selectedCourse = '';
    @track attendanceDate = '';
    @track students = [];
    @track courseSummaries = [];
    @track attendanceRecords = [];
    @track courseOptions = [];
    @track message = '';
    @track isSuccess = false;
    @track isLoading = false;
    @track isLoadingRecords = false;
    @track showRecordsTable = false;
    @track selectedStudentName = '';
    @track sortedBy = 'Date__c';
    @track sortedDir = 'desc';

    // Wire result refs for refreshApex
    wiredStudentsResult;
    wiredSummariesResult;

    tableColumns = COLUMNS;

    // ── Computed: today's date string for max date picker ──
    get todayDate() {
        return new Date().toISOString().split('T')[0];
    }

    // ── Computed: has students list ────────────────────────
    get hasStudents() {
        return this.students && this.students.length > 0;
    }

    // ── Computed: has summaries ────────────────────────────
    get hasSummaries() {
        return this.courseSummaries &&
            this.courseSummaries.length > 0;
    }

    // ── Computed: no attendance records ───────────────────
    get noRecords() {
        return !this.attendanceRecords ||
            this.attendanceRecords.length === 0;
    }

    // ── Computed: dynamic counters ──────────────────────────
    get presentCount() {
        return this.students.filter(s => s.isPresent).length;
    }

    get absentCount() {
        return this.students.filter(s => !s.isPresent).length;
    }

    get totalStudentCount() {
        return this.students.length;
    }

    // ── Computed: table title ──────────────────────────────
    get recordsTableTitle() {
        return 'Attendance Records — ' +
            this.selectedStudentName;
    }

    // ── Computed: message banner CSS class ────────────────
    get messageClass() {
        const base = 'slds-notify slds-notify_toast ' +
            'slds-m-bottom_medium ';
        return this.isSuccess
            ? base + 'slds-theme_success'
            : base + 'slds-theme_error';
    }

    // ── Wire: Load courses on mount ────────────────────────
    @wire(getCourses)
    wiredCourses({ data, error }) {
        if (data) {
            this.courseOptions = data.map(c => ({
                label: c.Name,
                value: c.Id
            }));
        } else if (error) {
            this.showToast('Error',
                'Failed to load courses.', 'error');
        }
    }

    // ── Handle course change ───────────────────────────────
    handleCourseChange(event) {
        this.selectedCourse = event.detail.value;
        this.students = [];
        this.courseSummaries = [];
        this.showRecordsTable = false;
        this.clearMessage();
        this.loadStudents();
        this.loadSummaries();
    }

    // ── Load students for selected course ─────────────────
    loadStudents() {
        if (!this.selectedCourse) return;

        getStudentsByCourse({ courseId: this.selectedCourse })
            .then(data => {
                // Default every student to Absent locally
                this.students = data.map(s => ({
                    ...s,
                    isPresent: false,
                    statusBadge: this.getBadgeClass(s.Attendance_Status__c)
                }));
            })
            .catch(error => {
                this.showToast('Error', error.body?.message || 'Failed to load students.', 'error');
            });
    }

    // ── Load course attendance summaries ──────────────────
    loadSummaries() {
        if (!this.selectedCourse) return;

        getCourseSummaries({ courseId: this.selectedCourse })
            .then(data => {
                // Add computed UI properties
                this.courseSummaries = data.map(s => ({
                    ...s,
                    cardClass: this.getCardClass(s),
                    badgeClass: this.getPercentBadge(s),
                    progressStyle: this.getProgressStyle(s)
                }));
            })
            .catch(error => {
                this.showToast('Error',
                    error.body?.message ||
                    'Failed to load summaries.', 'error');
            });
    }

    // ── Handle date change ─────────────────────────────────
    handleDateChange(event) {
        this.attendanceDate = event.target.value;
    }

    // ── Interactive Toggle Handlers ────────────────────────
    toggleAttendance(event) {
        const studentId = event.currentTarget.dataset.id;
        this.students = this.students.map(s => {
            if (s.Id === studentId) {
                return { ...s, isPresent: !s.isPresent };
            }
            return s;
        });
    }

    markAllPresent() {
        this.students = this.students.map(s => ({ ...s, isPresent: true }));
    }

    markAllAbsent() {
        this.students = this.students.map(s => ({ ...s, isPresent: false }));
    }

    // ── Mark attendance ────────────────────────────────────
    // ── Mark attendance ────────────────────────────────────
    handleMarkAttendance() {
        if (!this.selectedCourse || !this.attendanceDate) {
            this.showMessage('Please select a course and date.', false);
            return;
        }

        const presentIds = this.students.filter(s => s.isPresent).map(s => s.Id);
        const absentIds = this.students.filter(s => !s.isPresent).map(s => s.Id);

        if (this.students.length === 0) return;

        this.isLoading = true;
        this.clearMessage();

        let submissions = [];

        // Note: Existing Apex takes a single status per batch, 
        // so we fire requests mapped for Present and Absent.
        if (presentIds.length > 0) {
            submissions.push(markAttendance({
                studentIds: presentIds,
                attendDate: this.attendanceDate,
                status: 'Present'
            }));
        }

        if (absentIds.length > 0) {
            submissions.push(markAttendance({
                studentIds: absentIds,
                attendDate: this.attendanceDate,
                status: 'Absent'
            }));
        }

        Promise.all(submissions)
            .then(() => {
                this.showMessage('Attendance successfully submitted.', true);
                this.showToast('Success', 'Attendance submitted.', 'success');
                // Refresh summaries
                this.loadSummaries();
                // Reset to defaults
                this.markAllAbsent();
            })
            .catch(error => {
                const msg = error.body?.message || 'Failed to submit attendance.';
                this.showMessage(msg, false);
                this.showToast('Error', msg, 'error');
            })
            .finally(() => {
                this.isLoading = false;
            });
    }

    // ── View attendance records for a student ──────────────
    handleViewRecords(event) {
        const studentId = event.target.dataset.id;
        const summary = this.courseSummaries
            .find(s => s.studentId === studentId);

        if (!summary) return;

        this.selectedStudentName = summary.studentName;
        this.showRecordsTable = true;
        this.isLoadingRecords = true;
        this.attendanceRecords = [];

        getAttendanceRecords({ studentId: studentId })
            .then(data => {
                // Flatten nested fields for datatable
                this.attendanceRecords = data.map(r => ({
                    ...r,
                    studentName: r.Student__r?.Name || '',
                    statusClass: r.Status__c === 'Present'
                        ? 'slds-text-color_success'
                        : 'slds-text-color_error'
                }));
            })
            .catch(error => {
                this.showToast('Error',
                    error.body?.message ||
                    'Failed to load records.', 'error');
            })
            .finally(() => {
                this.isLoadingRecords = false;
            });
    }

    // ── Sort datatable ─────────────────────────────────────
    handleSort(event) {
        const { fieldName, sortDirection } = event.detail;
        this.sortedBy = fieldName;
        this.sortedDir = sortDirection;

        const sorted = [...this.attendanceRecords]
            .sort((a, b) => {
                let vA = a[fieldName] || '';
                let vB = b[fieldName] || '';
                return sortDirection === 'asc'
                    ? String(vA).localeCompare(String(vB))
                    : String(vB).localeCompare(String(vA));
            });
        this.attendanceRecords = sorted;
    }

    // ── UI Helpers ─────────────────────────────────────────

    getCardClass(s) {
        const base = 'attendance-card slds-box ' +
            'slds-box_small slds-m-bottom_small ';
        if (s.attendanceStatus === 'Critical')
            return base + 'card-critical';
        if (s.attendanceStatus === 'At Risk')
            return base + 'card-at-risk';
        return base + 'card-good';
    }

    getPercentBadge(s) {
        if (s.attendanceStatus === 'Critical')
            return 'badge badge-critical';
        if (s.attendanceStatus === 'At Risk')
            return 'badge badge-warning';
        return 'badge badge-success';
    }

    getProgressStyle(s) {
        const pct = Math.min(
            Math.max(s.percentage || 0, 0), 100
        );
        let color = '#2e844a'; // green
        if (pct < 60) color = '#ba0517'; // red
        else if (pct < 75) color = '#dd7a01'; // amber
        return `width:${pct}%;background-color:${color};` +
            `height:8px;border-radius:4px;` +
            `transition:width 0.5s ease;`;
    }

    getBadgeClass(status) {
        if (status === 'Critical') return 'badge-critical';
        if (status === 'At Risk') return 'badge-warning';
        return 'badge-success';
    }

    showMessage(msg, success) {
        this.message = msg;
        this.isSuccess = success;
    }

    clearMessage() {
        this.message = '';
    }

    showToast(title, message, variant) {
        this.dispatchEvent(
            new ShowToastEvent({ title, message, variant })
        );
    }
}