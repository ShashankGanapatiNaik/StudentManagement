import { LightningElement, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getAllCourses  from '@salesforce/apex/StudentManagementController.getAllCourses';
import getAllTeachers from '@salesforce/apex/StudentManagementController.getAllTeachers';
import assignTeacher  from '@salesforce/apex/StudentManagementController.assignTeacher';

export default class AssignTeacher extends LightningElement {

    // ── Existing Fields ──────────────────────────────────────
    @track selectedTeacher = '';
    @track subjectName     = '';
    @track selectedCourse  = '';
    @track teacherOptions  = [];
    @track courseOptions   = [];
    @track isLoading       = false;
    @track message         = '';
    @track isSuccess       = false;

    // ── New Fields (Added) ───────────────────────────────────
    @track email           = '';
    @track experience      = '';
    @track specialization  = '';

    // ── Load Courses ─────────────────────────────────────────
    @wire(getAllCourses)
    wiredCourses({ data, error }) {
        if (data) {
            this.courseOptions = data.map(c => ({
                label: c.Name,
                value: c.Id
            }));
        } else if (error) {
            this.showToast('Error', 'Failed to load courses.', 'error');
        }
    }

    // ── Load Teachers ────────────────────────────────────────
    @wire(getAllTeachers)
    wiredTeachers({ data, error }) {
        if (data) {
            this.teacherOptions = data.map(t => ({
                label: t.Name,
                value: t.Id
            }));
        } else if (error) {
            this.showToast('Error', 'Failed to load teachers.', 'error');
        }
    }

    // ── Handlers ─────────────────────────────────────────────
    handleTeacherChange(event) { 
        this.selectedTeacher = event.detail.value; 
    }

    handleSubjectChange(event) { 
        this.subjectName = event.target.value;  
    }

    handleCourseChange(event) {  
        this.selectedCourse = event.detail.value; 
    }

    // New Handlers
    handleEmailChange(event) {
        this.email = event.target.value;
    }

    handleExperienceChange(event) {
        this.experience = event.target.value;
    }

    handleSpecializationChange(event) {
        this.specialization = event.target.value;
    }

    // ── UI Helpers ───────────────────────────────────────────
    get messageClass() {
        return this.isSuccess
            ? 'slds-notify slds-notify_toast slds-theme_success slds-m-bottom_small'
            : 'slds-notify slds-notify_toast slds-theme_error slds-m-bottom_small';
    }

    get messageIcon() {
        return this.isSuccess ? 'utility:success' : 'utility:error';
    }

    // ── Validation ───────────────────────────────────────────
    validateForm() {
        if (!this.selectedTeacher) {
            this.showToast('Validation', 'Please select a Teacher.', 'warning');
            return false;
        }
        if (!this.subjectName || !this.subjectName.trim()) {
            this.showToast('Validation', 'Subject Name is required.', 'warning');
            return false;
        }
        if (!this.selectedCourse) {
            this.showToast('Validation', 'Please select a Course.', 'warning');
            return false;
        }
        return true;
    }

    // ── Assign Teacher ───────────────────────────────────────
    handleAssign() {
        if (!this.validateForm()) return;

        this.isLoading = true;
        this.message   = '';

        assignTeacher({
            teacherId     : this.selectedTeacher,
            subjectName   : this.subjectName,
            courseId      : this.selectedCourse,
            email         : this.email,
            experience    : this.experience,
            specialization: this.specialization
        })
        .then(result => {
            this.isSuccess = true;
            this.message   = result;

            this.showToast('Success 🎉', result, 'success');

            this.resetForm();
        })
        .catch(error => {
            this.isSuccess = false;
            this.message   = error.body?.message || 'An error occurred.';

            this.showToast('Error', this.message, 'error');
        })
        .finally(() => {
            this.isLoading = false;
        });
    }

    // ── Reset ────────────────────────────────────────────────
    resetForm() {
        this.selectedTeacher = '';
        this.subjectName     = '';
        this.selectedCourse  = '';
        this.email           = '';
        this.experience      = '';
        this.specialization  = '';
    }

    // ── Toast Helper ─────────────────────────────────────────
    showToast(title, message, variant) {
        this.dispatchEvent(
            new ShowToastEvent({ title, message, variant })
        );
    }
}