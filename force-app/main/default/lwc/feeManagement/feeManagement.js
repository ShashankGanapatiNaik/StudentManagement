import { LightningElement, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex }    from '@salesforce/apex';
import getAllStudents   from '@salesforce/apex/FeeController.getAllStudents';
import getStudentFees  from '@salesforce/apex/FeeController.getStudentFees';
import addFee          from '@salesforce/apex/FeeController.addFee';
import markAsPaid      from '@salesforce/apex/FeeController.markAsPaid';

const COLUMNS = [
    { label: 'Fee Name',  fieldName: 'Name',       type: 'text'     },
    { label: 'Fee Type',  fieldName: 'Fee_Type__c', type: 'text'     },
    { label: 'Amount',    fieldName: 'Amount__c',   type: 'currency' },
    { label: 'Due Date',  fieldName: 'Due_Date__c', type: 'date'     },
    { label: 'Paid Date', fieldName: 'Paid_Date__c',type: 'date'     },
    {
        label: 'Status',
        fieldName: 'Status__c',
        type: 'text',
        cellAttributes: {
            class: { fieldName: 'statusClass' }
        }
    },
    {
        type: 'action',
        typeAttributes: {
            rowActions: [
                { label: 'Mark as Paid', name: 'pay' }
            ]
        }
    }
];

export default class FeeManagement extends LightningElement {

    @track selectedStudent = '';
    @track filterStudent   = '';
    @track feeType         = 'Tuition Fee';
    @track amount          = '';
    @track dueDate         = '';
    @track studentOptions  = [];
    @track feeRecords      = [];
    @track isLoading       = false;
    @track isLoadingFees   = false;
    @track message         = '';
    @track isSuccess       = false;

    columns = COLUMNS;
    wiredFeesResult;

    feeTypeOptions = [
        { label: 'Tuition Fee',   value: 'Tuition Fee'   },
        { label: 'Exam Fee',      value: 'Exam Fee'       },
        { label: 'Library Fee',   value: 'Library Fee'    },
        { label: 'Lab Fee',       value: 'Lab Fee'        },
        { label: 'Transport Fee', value: 'Transport Fee'  }
    ];

    @wire(getAllStudents)
    wiredStudents({ data, error }) {
        if (data) {
            this.studentOptions = data.map(s => ({
                label: s.Name + ' (' +
                       (s.Student_ID__c || 'N/A') + ')',
                value: s.Id
            }));
        } else if (error) {
            this.showToast('Error',
                'Failed to load students.', 'error');
        }
    }

    get messageClass() {
        return this.isSuccess
            ? 'slds-notify slds-notify_toast ' +
              'slds-theme_success slds-m-bottom_small'
            : 'slds-notify slds-notify_toast ' +
              'slds-theme_error slds-m-bottom_small';
    }

    get noFees() {
        return !this.feeRecords ||
                this.feeRecords.length === 0;
    }

    get hasFees() {
        return this.feeRecords &&
               this.feeRecords.length > 0;
    }

    get totalAmount() {
        return this.feeRecords
            .reduce((sum, f) =>
                sum + (f.Amount__c || 0), 0)
            .toFixed(2);
    }

    get paidAmount() {
        return this.feeRecords
            .filter(f => f.Status__c === 'Paid')
            .reduce((sum, f) =>
                sum + (f.Amount__c || 0), 0)
            .toFixed(2);
    }

    get dueAmount() {
        return this.feeRecords
            .filter(f => f.Status__c !== 'Paid')
            .reduce((sum, f) =>
                sum + (f.Amount__c || 0), 0)
            .toFixed(2);
    }

    handleStudentChange(e) {
        this.selectedStudent = e.detail.value;
    }
    handleFeeTypeChange(e) {
        this.feeType = e.detail.value;
    }
    handleAmountChange(e) {
        this.amount = e.target.value;
    }
    handleDueDateChange(e) {
        this.dueDate = e.target.value;
    }

    handleFilterChange(e) {
        this.filterStudent = e.detail.value;
        this.loadFees();
    }

    loadFees() {
        if (!this.filterStudent) return;
        this.isLoadingFees = true;

        getStudentFees({ studentId: this.filterStudent })
            .then(data => {
                this.feeRecords = data.map(f => ({
                    ...f,
                    statusClass:
                        f.Status__c === 'Paid'
                            ? 'slds-text-color_success'
                        : f.Status__c === 'Overdue'
                            ? 'slds-text-color_error'
                            : 'slds-text-color_weak'
                }));
            })
            .catch(error => {
                this.showToast('Error',
                    error.body?.message ||
                    'Failed to load fees.', 'error');
            })
            .finally(() => {
                this.isLoadingFees = false;
            });
    }

    handleAddFee() {
        if (!this.selectedStudent ||
            !this.amount || !this.dueDate) {
            this.showToast('Validation',
                'Please fill all fields.', 'warning');
            return;
        }

        this.isLoading = true;
        this.message   = '';

        addFee({
            studentId: this.selectedStudent,
            amount:    parseFloat(this.amount),
            dueDate:   this.dueDate,
            feeType:   this.feeType
        })
        .then(result => {
            this.isSuccess = true;
            this.message   = result;
            this.showToast('Success',
                result, 'success');
            this.resetForm();
            if (this.filterStudent ===
                this.selectedStudent) {
                this.loadFees();
            }
        })
        .catch(error => {
            this.isSuccess = false;
            this.message   =
                error.body?.message || 'Error occurred.';
            this.showToast('Error',
                this.message, 'error');
        })
        .finally(() => {
            this.isLoading = false;
        });
    }

    handleRowAction(event) {
        const action = event.detail.action.name;
        const row    = event.detail.row;

        if (action === 'pay') {
            markAsPaid({ feeId: row.Id })
                .then(result => {
                    this.showToast('Success',
                        result, 'success');
                    this.loadFees();
                })
                .catch(error => {
                    this.showToast('Error',
                        error.body?.message ||
                        'Failed to update.', 'error');
                });
        }
    }

    resetForm() {
        this.selectedStudent = '';
        this.amount          = '';
        this.dueDate         = '';
        this.feeType         = 'Tuition Fee';
    }

    showToast(title, message, variant) {
        this.dispatchEvent(
            new ShowToastEvent({ title, message, variant })
        );
    }
}