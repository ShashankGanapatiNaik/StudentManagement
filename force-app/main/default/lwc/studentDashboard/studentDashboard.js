import { LightningElement, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex } from '@salesforce/apex';
import getAllStudents      from '@salesforce/apex/StudentManagementController.getAllStudents';
import getAllCourses       from '@salesforce/apex/StudentManagementController.getAllCourses';
import deleteStudent      from '@salesforce/apex/StudentManagementController.deleteStudent';
import updateStudentStatus from '@salesforce/apex/StudentManagementController.updateStudentStatus';

// DataTable column definitions
const COLUMNS = [
    {
        label: 'Student Name',
        fieldName: 'Name',
        type: 'text',
        sortable: true
    },
    {
        label: 'Student ID',
        fieldName: 'Student_ID__c',
        type: 'text',
        sortable: true
    },
    {
        label: 'Email',
        fieldName: 'Email__c',
        type: 'email'
    },
    {
        label: 'Course',
        fieldName: 'CourseName',   // flattened below
        type: 'text',
        sortable: true
    },
    {
        label: 'Status',
        fieldName: 'Status__c',
        type: 'text',
        editable: true             // inline edit
    },
    {
        label: 'Enrolled On',
        fieldName: 'Enrollment_Date__c',
        type: 'date'
    },
    {
        type: 'action',
        typeAttributes: {
            rowActions: [
                { label: 'View',   name: 'view'   },
                { label: 'Delete', name: 'delete' }
            ]
        }
    }
];

export default class StudentDashboard extends LightningElement {

    @track columns          = COLUMNS;
    @track allStudents      = [];
    @track filteredStudents = [];
    @track courseOptions    = [];
    @track selectedCourse   = '';
    @track isLoading        = false;
    @track hasError         = false;
    @track errorMessage     = '';
    @track draftValues      = [];
    @track showDeleteModal  = false;
    @track studentToDelete  = {};
    @track sortedBy         = '';
    @track sortedDirection  = 'asc';

    hideCheckbox = true;
    wiredStudentsResult;

    // ── Wire: Load all students ────────────────────────────
    @wire(getAllStudents)
    wiredStudents(result) {
        this.wiredStudentsResult = result;
        this.isLoading = true;
        if (result.data) {
            // Flatten nested Course__r.Name for datatable
            this.allStudents = result.data.map(s => ({
                ...s,
                CourseName: s.Course_c__r?.Name || 'N/A'
            }));
            this.filteredStudents = [...this.allStudents];
            this.hasError  = false;
        } else if (result.error) {
            this.hasError     = true;
            this.errorMessage =
                result.error.body?.message ||
                'Failed to load students.';
        }
        this.isLoading = false;
    }

    // ── Wire: Load courses for filter dropdown ─────────────
    @wire(getAllCourses)
    wiredCourses({ data, error }) {
        if (data) {
            this.courseOptions = [
                { label: 'All Courses', value: '' },
                ...data.map(c => ({
                    label: c.Name,
                    value: c.Id
                }))
            ];
        }
    }

    // ── Computed: total count label ────────────────────────
    get totalCount() {
        return `${this.filteredStudents.length} Student(s)`;
    }

    get noResults() {
        return !this.isLoading &&
               this.filteredStudents.length === 0;
    }

    // ── Filter by Course ───────────────────────────────────
    handleCourseFilter(event) {
        this.selectedCourse = event.detail.value;
        this.applyFilter();
    }

    applyFilter() {
        if (!this.selectedCourse) {
            this.filteredStudents = [...this.allStudents];
        } else {
            this.filteredStudents = this.allStudents.filter(
                s => s.Course__c === this.selectedCourse
            );
        }
    }

    clearFilter() {
        this.selectedCourse   = '';
        this.filteredStudents = [...this.allStudents];
    }

    // ── Sort column ────────────────────────────────────────
    handleSort(event) {
        const { fieldName, sortDirection } = event.detail;
        this.sortedBy        = fieldName;
        this.sortedDirection = sortDirection;

        const sorted = [...this.filteredStudents].sort((a, b) => {
            let valA = a[fieldName] || '';
            let valB = b[fieldName] || '';
            return sortDirection === 'asc'
                ? valA.localeCompare(valB)
                : valB.localeCompare(valA);
        });
        this.filteredStudents = sorted;
    }

    // ── Row Actions: View / Delete ─────────────────────────
    handleRowAction(event) {
        const action  = event.detail.action.name;
        const row     = event.detail.row;

        if (action === 'delete') {
            this.studentToDelete  = row;
            this.showDeleteModal  = true;
        } else if (action === 'view') {
            this.showToast(
                'Info',
                'Viewing: ' + row.Name,
                'info'
            );
        }
    }

    // ── Delete Modal ───────────────────────────────────────
    closeDeleteModal() { this.showDeleteModal = false; }

    confirmDelete() {
        this.showDeleteModal = false;
        this.isLoading       = true;

        deleteStudent({ studentId: this.studentToDelete.Id })
            .then(() => {
                this.showToast(
                    'Deleted',
                    this.studentToDelete.Name +
                    ' was removed.',
                    'success'
                );
                return refreshApex(this.wiredStudentsResult);
            })
            .catch(error => {
                this.showToast(
                    'Error',
                    error.body?.message || 'Delete failed.',
                    'error'
                );
            })
            .finally(() => {
                this.isLoading = false;
            });
    }

    // ── Inline Edit Save ───────────────────────────────────
    handleSave(event) {
        const draftValues = event.detail.draftValues;
        this.isLoading    = true;

        const updatePromises = draftValues.map(draft =>
            updateStudentStatus({
                studentId : draft.Id,
                newStatus : draft.Status__c
            })
        );

        Promise.all(updatePromises)
            .then(() => {
                this.showToast(
                    'Saved',
                    'Student status updated!',
                    'success'
                );
                this.draftValues = [];
                return refreshApex(this.wiredStudentsResult);
            })
            .catch(error => {
                this.showToast(
                    'Error',
                    error.body?.message || 'Save failed.',
                    'error'
                );
            })
            .finally(() => {
                this.isLoading = false;
            });
    }

    // ── Toast Helper ───────────────────────────────────────
    showToast(title, message, variant) {
        this.dispatchEvent(
            new ShowToastEvent({ title, message, variant })
        );
    }
}